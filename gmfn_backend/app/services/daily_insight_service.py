from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.models import (
    Clan,
    ClanMembership,
    MarketplaceShop,
    MarketWisdomEntry,
    MarketWisdomExposure,
    MarketWisdomGenerationRun,
    MarketWisdomSource,
    User,
)
from app.services.market_wisdom_commerce_signal_service import (
    build_market_wisdom_commerce_signal,
)


MARKET_WISDOM_STATUSES = {
    "draft",
    "generated",
    "review_required",
    "approved",
    "rejected",
    "retired",
}

MARKET_WISDOM_SOURCE_TYPES = {
    "cultural_tradition",
    "faith_tradition",
    "gsn_activity",
    "named_source",
    "research_field",
    "general_practical_wisdom",
}

LEGACY_DEPARTMENTS = (
    {"key": "business-enterprise", "name": "Business & Enterprise"},
    {"key": "economics-finance", "name": "Economics & Finance"},
    {"key": "leadership-management", "name": "Leadership & Management"},
    {"key": "psychology-personal-growth", "name": "Psychology & Personal Growth"},
    {"key": "community-society-values", "name": "Community, Society & Values"},
)

LEGACY_SOURCE_STREAMS = {
    "gsn-activity": "GSN activity and evidence",
    "practical-knowledge": "Practical and professional knowledge",
    "research-knowledge": "Academic and research knowledge",
    "cultural-wisdom": "Cultural traditions and proverbs",
    "faith-wisdom": "Faith and religious traditions",
}

LEGACY_MENTOR_LANGUAGE_MARKERS = {
    "accountable structure",
    "bounded evidence",
    "capacity",
    "community context is shaping this reading",
    "context is shaping this reading",
    "current reading is being shaped",
    "economic signal",
    "evidence",
    "governance",
    "governance evidence",
    "operational alignment",
    "process signal",
    "trust signal",
}

LEGACY_MENTOR_VISIBLE_FIELDS = (
    "title",
    "short_message",
    "explanation",
    "action_prompt",
)

MARKET_WISDOM_SEED_COPY_VERSION = 3

LEGACY_THINK_APPLY_MOVE_CHALLENGES = {
    "RECORD": {
        "scenario": (
            "You and another person remember the same agreement differently. "
            "There is no complete note showing what was promised."
        ),
        "question": (
            "How would you find out what happened, decide which facts matter, and write a fair next step that both people can understand?"
        ),
    },
    "CAPACITY": {
        "scenario": (
            "A customer offers you a large job that could bring good money, but you are not sure your time, stock, and helpers are enough."
        ),
        "question": (
            "How would you decide what you can honestly promise, what you may need to change, and how you would explain your decision to the customer?"
        ),
    },
    "UPDATE": {
        "scenario": (
            "You promised to finish something today, but a real problem means it will be late and the other person has not heard from you."
        ),
        "question": (
            "What would you tell the person now, what facts would you include, and why would your message help them decide what to do next?"
        ),
    },
    "TIMING": {
        "scenario": (
            "An opportunity looks useful, but one important fact is still missing and waiting too long could also cost you."
        ),
        "question": (
            "How would you decide whether to act now, wait, or take a smaller first step, and what would make your choice reasonable?"
        ),
    },
    "REVIEW": {
        "scenario": (
            "The same kind of problem seems to have happened several times, but each event has a slightly different explanation."
        ),
        "question": (
            "How would you check whether there is a real pattern, consider another explanation, and decide what practical response is fair?"
        ),
    },
    "SMALL": {
        "scenario": (
            "You have a useful goal, but the work feels too large and you have already delayed starting it twice."
        ),
        "question": (
            "How would you choose the first small job, show that it is useful, and decide what you should do after it is finished?"
        ),
    },
    "BOUNDARY": {
        "scenario": (
            "Someone asks you for more time, money, or help after the first agreement has already become difficult."
        ),
        "question": (
            "How would you decide what limit is fair, explain it without insulting the person, and identify what would need to happen before you reconsider?"
        ),
    },
    "FOLLOWUP": {
        "scenario": (
            "A task may be finished, delayed, or passed to somebody else, but the people affected do not know which is true."
        ),
        "question": (
            "How would you establish what happened, tell the right people, and decide whether another action is still needed?"
        ),
    },
    "REPAIR": {
        "scenario": (
            "A customer or community member says that something you promised went wrong, but you do not yet know the full cause."
        ),
        "question": (
            "How would you check the problem, consider the other person's experience, and choose a first repair step without making a promise you cannot keep?"
        ),
    },
    "NEXT": {
        "scenario": (
            "Several people know about an important job, yet everyone seems to expect somebody else to do it."
        ),
        "question": (
            "How would you choose the right person for the next job, make sure they can do it, and explain how the group will know it is complete?"
        ),
    },
}

LEGACY_THINK_APPLY_CATEGORY_CHALLENGES = {
    "finance": {
        "scenario": (
            "You have limited money and two useful choices in front of you. Choosing one means delaying the other."
        ),
        "question": (
            "How would you compare the choices, identify what you may be giving up, and defend the first action you would take?"
        ),
    },
    "trust": {
        "scenario": (
            "You need to decide whether to rely on someone, but the information you have is useful and still incomplete."
        ),
        "question": (
            "How would you check what is known, consider what may still be missing, and choose a fair next step without treating uncertainty as proof of bad character?"
        ),
    },
    "customer behaviour": {
        "scenario": (
            "A customer is unhappy, but you are not yet sure whether the main problem is the product, the delivery, or the way you communicated."
        ),
        "question": (
            "How would you find the real cause, compare the possible explanations, and choose the first action most likely to rebuild confidence?"
        ),
    },
    "governance": {
        "scenario": (
            "A community concern needs a decision, but discussing every detail publicly could embarrass people and spread an untested claim."
        ),
        "question": (
            "How would you protect private details, give the concern a fair hearing, and explain the first decision the leaders should make?"
        ),
    },
    "negotiation": {
        "scenario": (
            "Someone is pressing you to agree quickly, but you are not sure that both of you mean the same thing."
        ),
        "question": (
            "How would you discover the real request, compare the available choices, and explain the agreement or refusal you would make?"
        ),
    },
    "innovation": {
        "scenario": (
            "People suggest adding a new feature, but it will take time and may make the product harder for beginners to use."
        ),
        "question": (
            "How would you find out whether the need is real, compare the benefit with the extra difficulty, and decide what should be tested first?"
        ),
    },
    "work": {
        "scenario": (
            "You have talked about an important job for several days, but no useful part of it has been completed."
        ),
        "question": (
            "How would you identify what is blocking progress, choose a realistic first action, and explain how you will know that action helped?"
        ),
    },
}

LEGACY_THINK_APPLY_ENTRY_CHALLENGES = {
    "MW-ECON-INFORMATION-GAP-001": {
        "scenario": (
            "Chika is selling a used freezer for NGN 180,000. It was repaired last month, but the advert does not say this. "
            "A buyer asks why the price is lower than similar freezers."
        ),
        "mentor_explanation": (
            "A careful seller should not hide the repair or wait for the buyer to discover it. "
            "Chika can explain what was repaired, when it was repaired, whether she has a receipt or guarantee, "
            "and whether the freezer has worked properly since. The buyer may still say no, but the decision will be "
            "based on the real item instead of a surprise."
        ),
        "question": (
            "What would you tell the buyer before they decide, and why would that information help them?"
        ),
    },
}

MARKET_WISDOM_EXPOSURE_ACTIONS = {
    "shown": "shown_at",
    "opened": "opened_at",
    "dismissed": "dismissed_at",
    "acted_on": "acted_on_at",
}

MARKET_WISDOM_FEEDBACK_OPTIONS = {
    "helpful": {
        "label": "Useful",
        "effect": "Helps GSN prefer this reviewed lesson when similar facts return.",
        "suppression_scope": "none",
    },
    "already_doing": {
        "label": "Already doing this",
        "effect": "Hides this exact lesson for 30 days and shows another reviewed lesson. It does not affect access, visibility, or trust.",
        "suppression_scope": "entry",
    },
    "not_relevant": {
        "label": "Not relevant",
        "effect": "Hides this exact lesson for 30 days and shows another reviewed lesson. It does not affect access, visibility, or trust.",
        "suppression_scope": "entry",
    },
    "wrong_context": {
        "label": "Wrong context",
        "effect": "Hides this lesson for this context for 30 days and shows another reviewed lesson. It does not affect access, visibility, or trust.",
        "suppression_scope": "context",
    },
}

MARKET_WISDOM_FEEDBACK_SUPPRESSION_DAYS = 30
MARKET_WISDOM_EXPOSURE_VERSION_PREFIX = "mwv:"

PROHIBITED_MARKERS = {
    "revenge",
    "humiliate",
    "humiliation",
    "coerce",
    "coercion",
    "deceive",
    "deception",
    "dominate",
    "blacklist",
    "exploit",
    "discriminate",
    "surveillance",
    "psychological pressure",
    "predatory",
}

CHARACTER_JUDGEMENT_MARKERS = {
    "dishonest person",
    "weak person",
    "irresponsible person",
    "dangerous person",
    "untrustworthy person",
    "bad character",
}

STOP_WORDS = {
    "a",
    "an",
    "and",
    "are",
    "as",
    "at",
    "be",
    "before",
    "by",
    "for",
    "from",
    "in",
    "is",
    "it",
    "of",
    "on",
    "or",
    "that",
    "the",
    "this",
    "to",
    "with",
    "when",
    "your",
}

LEGACY_INSIGHTS: List[str] = [
    "Trust builds faster than capital.",
    "Save before spending.",
    "Consistency builds credibility.",
    "Profit is what you keep, not what you sell.",
    "Your reputation is financial capital.",
    "Reliable traders separate profit from working capital.",
    "Small daily savings become large future capital.",
    "Your reputation travels faster than your goods.",
    "Strong traders build relationships, not only sales.",
    "Repaying early increases your trust strength.",
    "A disciplined trader always knows today's balance.",
    "Growth comes from reinvesting profits.",
    "The market rewards reliability.",
    "Trust attracts opportunity.",
    "People support traders who honour commitments.",
]

MARKET_WISDOM_ACTION_REASON_OVERRIDES = {
    "MW-ECON-INFORMATION-GAP-001": (
        "Clear facts help the buyer feel safer and reduce arguments later."
    ),
}

LEGACY_ONE_TAP_AWAY_STORY = (
    "Listen carefully. Never bring a crowd to a door your own people cannot open.\n\n"
    "The afternoon before the next pilot, a test buyer found a public beans offer from a seller they had never met. "
    "They chose a quantity, entered their area and sent an enquiry.\n\n"
    "The seller's phone lit up.\n\n"
    "One tap should have opened the buyer's request. Instead, it left the seller on the notifications page. "
    "The enquiry was inside GSN. The seller could not reach it from the alert.\n\n"
    "Until then, the team had been thinking about more posts, more views and more buyers. Now they had watched one buyer do everything the next advert would ask of them. "
    "The seller was ready to look. The information was already there. The opportunity stalled between the alert and the screen.\n\n"
    "One afternoon remained. Where would you spend it?"
)

MARKET_WISDOM_PUBLIC_COPY_REPLACEMENTS = {
    "One event may be noise; a pattern can show where process, support, or repair is needed.": (
        "One record can mislead you. Three records help you see if the same problem "
        "keeps happening, so you know what to fix first."
    ),
}

SEED_WISDOM_ENTRIES: List[Dict[str, Any]] = [
    {
        "public_id": "MW-CASE-SELLER-ONE-TAP-AWAY",
        "title": "The Door You Cannot Open",
        "principle": "Fix the step blocking the next required action before paying to send more people through it.",
        "short_message": "Repair the blocked next step before buying more traffic.",
        "explanation": "The correct seller received the beans enquiry, but the notification opened the wrong screen. More traffic would have sent more buyers into the same broken handoff.",
        "story": LEGACY_ONE_TAP_AWAY_STORY,
        "business_application": "Trace one promotion from the first click to the person who must act next. Fix the first point where someone gets stuck.",
        "community_application": "When a member reports a blocked step, test the handoff before asking more people to use it.",
        "leadership_application": "Use evidence from the next required action before expanding a pilot.",
        "action_prompt": "Use one existing promotion and an ordinary phone. Do not buy more traffic. Trace the first click to the person who must act next, record where the handoff stops, and test one repair.",
        "warning": "This is a synthetic local pilot case. It proves the test handoff, not real buyer behaviour, seller response, or completed sales.",
        "when_to_apply": "Use when attention, enquiries, or referrals are increasing but the next actor cannot complete the required step.",
        "when_not_to_apply": "Do not treat a working local test as proof of demand, profit, or willingness to pay.",
        "case_status": "GSN pilot case study - synthetic test.",
        "decision_prompt": "You have one afternoon before the next pilot. Which do you do first: test more traffic, clarify the buyer-facing advert, or repair the seller's next tap? What evidence would change your mind?",
        "decision_choices": [
            {"id": "more-traffic", "label": "Test more traffic."},
            {"id": "clarify-advert", "label": "Clarify the buyer-facing advert."},
            {"id": "repair-next-tap", "label": "Repair the seller's next tap."},
        ],
        "outcome": "The team fixed the notification route. On the local rerun, the seller opened the exact enquiry. The handoff worked in the test setup, but real buyer behaviour, seller response, and completed sales remained unproven.",
        "mechanism": "The blocked step was the seller's next required action. Repairing that handoff made the existing enquiry usable; buying more reach would not have repaired it.",
        "proof_next_week": "Bring back three facts: where the handoff stopped, what you changed, and whether a new person completed the next step without help. If nobody tried it, say: not enough evidence.",
        "completion_boundary": "You are done when you can name the first stuck point, the repair you tested, and whether a new person passed that step without help.",
        "category": "Legacy",
        "subcategory": "decision-case",
        "behaviour_tags": ["decision", "handoff", "pilot", "evidence"],
        "context_tags": ["marketplace", "spotlight", "seller", "pilot"],
        "audience_tags": ["merchant", "founder", "leader"],
        "related_gsn_modules": ["Spotlight", "Marketplace", "DemandBox", "Shop Control"],
        "source_type": "general_practical_wisdom",
        "source_title": "GSN local Route 3 integrated browser test",
        "source_note": "Synthetic local test case. The rerun verified the notification handoff only; it did not test real buyers, seller response, completed sales, or payment.",
        "evidence_level": "local_test",
        "confidence_level": "high",
        "ethical_risk_level": "low",
        "sensitivity_level": "low",
    },
    {
        "public_id": "MW-SEED-TRUST-001",
        "title": "Make Trust Readable",
        "principle": "Trust becomes more useful when the behaviour behind it can be checked.",
        "short_message": "Before value moves, make the trust record easy to read.",
        "explanation": "A calm visible record reduces guessing and helps people decide with less fear.",
        "business_application": "Use identity, delivery, payment, and follow-up records before a trade decision.",
        "community_application": "Let community evidence support a decision without turning it into gossip.",
        "leadership_application": "Ask for evidence and context before approving risk for others.",
        "action_prompt": "Before you make your next promise, open GSN and check what has been written down.",
        "warning": "A visible record supports judgement; it is not a guarantee.",
        "when_to_apply": "Use before trade, support, verification, or release decisions.",
        "when_not_to_apply": "Do not use it to shame, rank, or label a person.",
        "category": "Trust",
        "subcategory": "evidence",
        "behaviour_tags": ["verification", "visible-record", "decision-support"],
        "context_tags": ["trade", "support", "community"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["TrustSlip", "Trust Passport", "Marketplace"],
        "source_type": "research_field",
        "source_title": "trust research",
        "source_note": "General source context only; wording is original GSN guidance.",
        "evidence_level": "practical",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-SEED-FINANCE-001",
        "title": "Keep Promises Small Enough To Keep",
        "principle": "A commitment becomes stronger when it fits the capacity of the person making it.",
        "short_message": "Choose the promise you can keep repeatedly.",
        "explanation": "Steady follow-through is more useful than an impressive promise that fails under pressure.",
        "business_application": "Set stock, delivery, and payment commitments around real cash and time limits.",
        "community_application": "Support members with plans that can survive ordinary life pressure.",
        "leadership_application": "Approve commitments that have room for follow-through, not only ambition.",
        "action_prompt": "Look at your next promise. Make it smaller if you are not sure you can keep it.",
        "warning": "Do not use commitment records as public punishment.",
        "when_to_apply": "Use before savings, repayment, support, or business targets.",
        "when_not_to_apply": "Do not apply when an emergency requires human discretion.",
        "category": "Finance",
        "subcategory": "commitment-discipline",
        "behaviour_tags": ["repayment", "savings", "overcommitment"],
        "context_tags": ["loan", "support", "focus-commitment"],
        "audience_tags": ["member", "borrower", "supporter"],
        "related_gsn_modules": ["Loans", "Focus Commitments", "Community Finance"],
        "source_type": "general_practical_wisdom",
        "source_title": "financial management practice",
        "source_note": "General practical wisdom, expressed in original GSN wording.",
        "evidence_level": "practical",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-SEED-MERCHANT-001",
        "title": "Response Is Part Of Delivery",
        "principle": "Customers trust a merchant more when silence does not hide the state of the order.",
        "short_message": "A clear update can protect trust before a delay becomes conflict.",
        "explanation": "Many disputes begin when people cannot tell whether a promise is still being handled.",
        "business_application": "Send a simple update when stock, dispatch, repair, or pickup timing changes.",
        "community_application": "Let community commerce reward clear follow-up instead of loud claims.",
        "leadership_application": "Review repeated silence as a process signal, not as a character label.",
        "action_prompt": "Send one clear update before the next customer asks twice.",
        "warning": "An update does not excuse repeated failure; it only keeps the record honest.",
        "when_to_apply": "Use when delivery, pickup, payment, or order response is delayed.",
        "when_not_to_apply": "Do not use vague updates to hide a known problem.",
        "category": "Customer behaviour",
        "subcategory": "merchant-response",
        "behaviour_tags": ["late-delivery", "unresponsiveness", "customer-update"],
        "context_tags": ["shop", "marketplace", "delivery"],
        "audience_tags": ["merchant", "seller", "leader"],
        "related_gsn_modules": ["Marketplace", "Shop Diaries", "Spotlight"],
        "source_type": "general_practical_wisdom",
        "source_title": "common business practice",
        "source_note": "General practical wisdom, expressed in original GSN wording.",
        "evidence_level": "practical",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-SEED-GOVERNANCE-001",
        "title": "Separate Review From Rumour",
        "principle": "A community decision is safer when the review path is visible and the private details stay protected.",
        "short_message": "Use a review record before a concern becomes public noise.",
        "explanation": "People need a safe place to explain a problem. The leaders can then check it without spreading private details.",
        "business_application": "Keep complaints attached to records, timelines, and resolution steps.",
        "community_application": "Protect members by separating evidence review from public accusation.",
        "leadership_application": "Make the next review step clear, owned, and time-bound.",
        "action_prompt": "Write the concern in the private place where the right leader can check it.",
        "warning": "Do not publish private behavioural data to force compliance.",
        "when_to_apply": "Use for complaints, delayed approvals, disputes, or repeated unresolved issues.",
        "when_not_to_apply": "Do not use when there is immediate safety risk requiring direct human intervention.",
        "category": "Governance",
        "subcategory": "review-boundary",
        "behaviour_tags": ["dispute", "delayed-decision", "review"],
        "context_tags": ["community", "admin", "governance"],
        "audience_tags": ["leader", "admin", "member"],
        "related_gsn_modules": ["Community Domain", "Admin", "Trust Events"],
        "source_type": "research_field",
        "source_title": "governance research",
        "source_note": "General source context only; wording is original GSN guidance.",
        "evidence_level": "practical",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-SEED-NEGOTIATION-001",
        "title": "Clarify Before You Push",
        "principle": "A difficult decision improves when people first clarify what each side is actually asking for.",
        "short_message": "Ask for the real request before you answer the pressure.",
        "explanation": "Clarifying the request can reduce conflict, reveal timing problems, and prevent a rushed promise.",
        "business_application": "Before agreeing to price, credit, delivery, or discount pressure, restate the request plainly.",
        "community_application": "Help members separate need, timing, and responsibility before support is approved.",
        "leadership_application": "Slow the decision enough to name the request, the evidence, and the next owner.",
        "action_prompt": "Restate the request in one sentence before deciding.",
        "warning": "Clarifying is not delaying; use it to make the next action cleaner.",
        "when_to_apply": "Use during negotiation, support requests, complaints, or pressure to decide quickly.",
        "when_not_to_apply": "Do not use questions to trap, embarrass, or manipulate another person.",
        "category": "Negotiation",
        "subcategory": "clarity",
        "behaviour_tags": ["pressure", "support-request", "decision"],
        "context_tags": ["trade", "loan", "governance"],
        "audience_tags": ["merchant", "leader", "member"],
        "related_gsn_modules": ["Loans", "Marketplace", "Community Home"],
        "source_type": "research_field",
        "source_title": "negotiation research",
        "source_note": "General source context only; wording is original GSN guidance.",
        "evidence_level": "practical",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-SEED-INNOVATION-001",
        "title": "Check The Need Before You Add More",
        "principle": "A product becomes stronger when each new feature is tied to real evidence of need.",
        "short_message": "Before you add something new, check that people truly need it.",
        "explanation": "More features can make an app harder to use. Add a feature only when the same real problem keeps coming back.",
        "business_application": "Before adding a new offer, check whether customers repeated the problem and acted on the solution.",
        "community_application": "Let community needs shape the next tool instead of adding every possible tool at once.",
        "leadership_application": "Approve expansion when the evidence shows pull, not only imagination.",
        "action_prompt": "Write down the user problem the next feature will solve before you build it.",
        "warning": "Useful complexity still becomes harmful when it arrives before users can absorb it.",
        "when_to_apply": "Use before feature expansion, pilot scope changes, or heavy workflow additions.",
        "when_not_to_apply": "Do not use it to block urgent fixes that protect trust or safety.",
        "category": "Innovation",
        "subcategory": "evidence-before-expansion",
        "behaviour_tags": ["feature-expansion", "customer-discovery", "pilot"],
        "context_tags": ["founder", "product", "business"],
        "audience_tags": ["founder", "leader", "admin"],
        "related_gsn_modules": ["Dashboard", "Protocol Status", "Pilot Readiness"],
        "source_type": "research_field",
        "source_title": "lean startup and product discovery practice",
        "source_note": "General source context only; wording is original GSN guidance.",
        "evidence_level": "practical",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-ROOTS-WEST-AFRICA-ACTION-001",
        "title": "Fill The Basket With Action",
        "principle": "Useful work turns a good intention into visible progress.",
        "short_message": "Talking doesn't fill the basket in the farm.",
        "explanation": "Good plans matter, but people see progress when you finish the next useful job.",
        "business_application": "Move one useful customer, stock, delivery, or record task from talk to completion.",
        "community_application": "Help members name one small action they can complete instead of adding more pressure.",
        "leadership_application": "Ask what was completed and what support is needed before adding another instruction.",
        "action_prompt": "Choose one useful business task you can finish today.",
        "warning": "Being busy is not the same as finishing the task that matters.",
        "when_to_apply": "Use when planning or discussion has not yet become action.",
        "when_not_to_apply": "Do not use it to blame someone who lacks the tools, time, safety, or support to act.",
        "category": "Work",
        "subcategory": "west-african-action-wisdom",
        "behaviour_tags": ["action", "follow-through", "regional-wisdom"],
        "context_tags": ["roots", "west-africa", "small-business"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Focus Commitments", "Shop", "Community Home"],
        "source_type": "general_practical_wisdom",
        "source_title": "West African proverb recorded by Smithsonian National Museum of African Art",
        "source_url": "https://africa.si.edu/wp-content/uploads/smit-wages-proverb.pdf",
        "source_note": "Brief traditional proverb quoted from Smithsonian teaching material. The source identifies it as West African but does not narrow the origin. The GSN explanation is original.",
        "evidence_level": "traditional_wisdom",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-ROOTS-WEST-AFRICA-RISK-001",
        "title": "Test The Water Carefully",
        "principle": "A small test can protect a person from risking everything at once.",
        "short_message": "No one tests the depth of a river with both feet.",
        "explanation": "Do not risk everything at once. A small test helps you learn before you spend more.",
        "business_application": "Try a small batch, short pilot, or limited offer before committing all your stock or cash.",
        "community_application": "Let members learn from a small safe trial before the community expects a large result.",
        "leadership_application": "Create room for a bounded test before asking people to carry a bigger risk.",
        "action_prompt": "Test the next idea on a small scale before spending more.",
        "warning": "Careful testing should reduce avoidable risk; it should not become fear that blocks every useful step.",
        "when_to_apply": "Use before a new product, larger order, unfamiliar supplier, or bigger commitment.",
        "when_not_to_apply": "Do not delay an urgent safety response that needs immediate human action.",
        "category": "Finance",
        "subcategory": "west-african-risk-wisdom",
        "behaviour_tags": ["small-test", "risk", "regional-wisdom"],
        "context_tags": ["roots", "west-africa", "small-business"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Community Finance", "Shop", "Market Wisdom"],
        "source_type": "general_practical_wisdom",
        "source_title": "West African proverb recorded by Smithsonian National Museum of African Art",
        "source_url": "https://africa.si.edu/wp-content/uploads/smit-wages-proverb.pdf",
        "source_note": "Brief traditional proverb quoted from Smithsonian teaching material. The source identifies it as West African but does not narrow the origin. The GSN explanation is original.",
        "evidence_level": "traditional_wisdom",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-ROOTS-EQUIANO-REINVEST-001",
        "title": "Grow From A Small Start",
        "principle": "Careful learning and reinvestment can help a small beginning become more useful over time.",
        "short_message": "Start with what you have. Keep some of the money you earn to help the work grow.",
        "explanation": "Equiano described starting with very little, learning from each trade, and using the returns carefully.",
        "business_application": "Keep the money for stock separate, record each small result, and reinvest only what the business can safely use.",
        "community_application": "Respect small beginnings and help members learn from real results without pretending effort removes every barrier.",
        "leadership_application": "Support evidence-led growth while recognising hardship, unfair conditions, and the need for practical support.",
        "action_prompt": "Write down the money you received, the money you spent, and what is safe to put back into the work.",
        "warning": "Equiano's experience was shaped by enslavement and injustice. Do not turn it into a claim that effort alone solves poverty.",
        "when_to_apply": "Use when deciding what a small business can safely reinvest after a real sale or completed job.",
        "when_not_to_apply": "Do not advise reinvestment when the money is needed for immediate safety or basic survival.",
        "category": "Finance",
        "subcategory": "african-merchant-history",
        "behaviour_tags": ["reinvestment", "cash-discipline", "regional-wisdom"],
        "context_tags": ["roots", "african-history", "small-business"],
        "audience_tags": ["member", "merchant", "founder"],
        "related_gsn_modules": ["Community Finance", "Shop Diary", "Market Wisdom"],
        "source_type": "named_source",
        "source_title": "The Interesting Narrative of the Life of Olaudah Equiano",
        "source_author": "Olaudah Equiano",
        "source_year": "1789",
        "source_url": "https://www.gutenberg.org/files/15399/15399-h/15399-h.htm",
        "source_note": "Original GSN paraphrase of Equiano's public-domain account of beginning with very small trading capital and learning through successive trades. This is not a quotation.",
        "evidence_level": "historical_source",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-REGION-EAST-AFRICA-DIGITAL-RECORD-001",
        "title": "Keep The Payment Story Together",
        "principle": "Convenient payment becomes more useful when the basic record remains clear.",
        "short_message": "A payment is easier to trust when the amount, person, purpose, and date stay together.",
        "explanation": "Mobile money can widen access, but a clear record still helps the buyer and seller remember what the payment was for.",
        "business_application": "Keep the payment reference beside the customer, item, amount, and date.",
        "community_application": "Teach members to keep a simple transaction record even when payment happens quickly by phone.",
        "leadership_application": "Do not confuse easy payment with verified purpose, delivery, or completion.",
        "action_prompt": "Match one recent mobile payment to its customer, purpose, amount, and date.",
        "warning": "A payment record does not prove delivery, quality, or agreement by itself.",
        "when_to_apply": "Use after a mobile-money or digital payment connected to a sale or service.",
        "when_not_to_apply": "Do not expose private payment details to people who are not part of the transaction.",
        "category": "Finance",
        "subcategory": "east-african-digital-trade",
        "behaviour_tags": ["mobile-money", "records", "regional-wisdom"],
        "context_tags": ["east-africa", "digital-finance", "small-business"],
        "audience_tags": ["member", "merchant", "buyer"],
        "related_gsn_modules": ["Trade Records", "Community Finance", "Shop"],
        "source_type": "research_field",
        "source_title": "World Bank digital-finance guidance and Kenya digital-finance indicators",
        "source_url": "https://digitalfinance.worldbank.org/country/kenya",
        "source_note": "Original GSN lesson informed by World Bank evidence on mobile money and digital financial inclusion. This is not a quotation and does not claim that digital payment proves fulfilment.",
        "evidence_level": "institutional_evidence",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-REGION-SOUTH-ASIA-MICROBUSINESS-001",
        "title": "Understand The Kind Of Business First",
        "principle": "A survival business, a stable small business, and a growth-ready business do not need the same advice.",
        "short_message": "Do not push every small business in the same direction. First learn what the owner is trying to survive, steady, or grow.",
        "explanation": "Every small business is different. First learn what the owner can manage and what the business needs most.",
        "business_application": "Separate the next survival need from the next stability step and the next growth investment.",
        "community_application": "Offer support that fits the member's current reality instead of assuming every business should expand immediately.",
        "leadership_application": "Ask what kind of constraint the owner faces before prescribing registration, borrowing, or expansion.",
        "action_prompt": "Name whether the next need is survival, stability, or growth before choosing support.",
        "warning": "Do not label a person by hardship or assume a small informal business lacks ambition.",
        "when_to_apply": "Use before advising a microbusiness about finance, formalisation, equipment, or growth.",
        "when_not_to_apply": "Do not use categories to deny a member the chance to explain their own goal.",
        "category": "Support",
        "subcategory": "south-asian-microbusiness-reality",
        "behaviour_tags": ["capacity", "support-fit", "regional-wisdom"],
        "context_tags": ["south-asia", "microbusiness", "informal-economy"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Market Wisdom", "Community Finance", "Focus Commitments"],
        "source_type": "research_field",
        "source_title": "World Bank research on informality and microenterprises in South Asia",
        "source_url": "https://www.worldbank.org/en/region/sar/publication/hidden-potential-rethinking-informality-in-south-asia",
        "source_note": "Original GSN lesson informed by World Bank findings that informal firms are diverse and do not share one cause or one suitable remedy. This is not a quotation.",
        "evidence_level": "institutional_evidence",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-REGION-JAPAN-LEAN-STOCK-001",
        "title": "Let Stock Follow Real Need",
        "principle": "Stock should support demand instead of trapping cash in items that are not moving.",
        "short_message": "Stock that waits too long holds cash that the business may need elsewhere.",
        "explanation": "Buying too much stock can trap money on the shelf. Buy more of what people need and less of what sits for a long time.",
        "business_application": "Check which item moves, which item waits, and which item should not be reordered yet.",
        "community_application": "Help sellers compare real demand before encouraging a larger stock purchase.",
        "leadership_application": "Treat unsold stock as tied-up cash, not as proof that the business is growing.",
        "action_prompt": "List the three slowest-moving items before the next stock purchase.",
        "warning": "Very low stock can also lose sales; the goal is a workable level, not zero stock.",
        "when_to_apply": "Use before restocking, expanding product lines, or tying up more working cash.",
        "when_not_to_apply": "Do not apply just-in-time assumptions where supply is unreliable or essential safety stock is needed.",
        "category": "Work",
        "subcategory": "japanese-lean-operations",
        "behaviour_tags": ["inventory", "waste", "regional-wisdom"],
        "context_tags": ["japan", "lean-operations", "small-business"],
        "audience_tags": ["merchant", "maker", "leader"],
        "related_gsn_modules": ["Shop Diaries", "Shop", "Market Wisdom"],
        "source_type": "named_source",
        "source_title": "Toyota Production System",
        "source_author": "Toyota Motor Corporation",
        "source_url": "https://www.toyota-global.com/company/history_of_toyota/75years/text/entering_the_automotive_business/chapter1/section4/item4.html",
        "source_note": "Original GSN small-business adaptation of Toyota's documented just-in-time and waste-reduction principles. This is not a quotation and is not a claim that every small firm should hold minimal stock.",
        "evidence_level": "operating_system",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-ECON-COOPERATIVE-RULES-001",
        "title": "Shared Effort Needs Clear Rules",
        "principle": "Cooperation becomes stronger when ownership, decisions, records, and benefits are understood.",
        "short_message": "People can achieve more together when everyone knows the rules, the record, and their part.",
        "explanation": "Working together can help everyone. It works best when each person knows the rules, their job, and how decisions are made.",
        "business_application": "Write who contributes, who decides, how records are kept, and how benefits or losses are handled.",
        "community_application": "Make the shared rule readable before asking members to contribute money, stock, or work.",
        "leadership_application": "Do not rely on goodwill where a clear democratic rule and usable record are needed.",
        "action_prompt": "Check that one shared activity clearly names the members, rule, record, and decision owner.",
        "warning": "A group name alone does not guarantee fairness, consent, or good governance.",
        "when_to_apply": "Use before a cooperative purchase, contribution, shared project, or member-owned activity.",
        "when_not_to_apply": "Do not present a proposed group arrangement as already approved by its members.",
        "category": "Community",
        "subcategory": "cooperative-economics",
        "behaviour_tags": ["cooperation", "shared-rules", "economic-theory"],
        "context_tags": ["cooperative", "local-economy", "governance"],
        "audience_tags": ["member", "leader", "merchant"],
        "related_gsn_modules": ["Community Domain", "Community Finance", "Focus Commitments"],
        "source_type": "research_field",
        "source_title": "International Labour Organization guidance on cooperatives and local development",
        "source_url": "https://www.ilo.org/publications/building-local-development-rural-areas-through-cooperatives-and-other",
        "source_note": "Original GSN lesson informed by ILO guidance on cooperatives, rural enterprise, employment, representation, and shared economic development. This is not a quotation.",
        "evidence_level": "institutional_guidance",
        "confidence_level": "medium",
    },
    {
        "public_id": "MW-ECON-INFORMATION-GAP-001",
        "title": "Give the Buyer the Missing Facts",
        "principle": "A buyer cannot make a fair choice when the seller keeps important facts hidden.",
        "short_message": "A buyer feels safer when the seller explains the item clearly.",
        "explanation": "The seller usually knows the item better than the buyer. Tell the buyer who is selling it, what it is, the price, its condition, and any problem that could affect the decision.",
        "business_application": "Explain the item, price, condition, limits, and contact details before asking the buyer to decide.",
        "community_application": "Help members separate facts they can check from claims that still need proof.",
        "leadership_application": "Give people the facts they need instead of asking them to trust a claim they cannot check.",
        "action_prompt": "Choose one item you sell. Add one important fact that a buyer may not know.",
        "warning": "More information is useful only when it is relevant, truthful, current, and safe to share.",
        "when_to_apply": "Use when a buyer or supporter is hesitant because important facts are unclear.",
        "when_not_to_apply": "Do not expose private information that the decision does not require.",
        "category": "Trade",
        "subcategory": "information-asymmetry",
        "behaviour_tags": ["buyer-evidence", "uncertainty", "economic-theory"],
        "context_tags": ["market", "trust", "trade"],
        "audience_tags": ["buyer", "seller", "leader"],
        "related_gsn_modules": ["Shop", "TrustSlip", "Marketplace"],
        "source_type": "research_field",
        "source_title": "Economic research on markets with asymmetric information",
        "source_url": "https://www.nobelprize.org/prizes/themes/the-sveriges-riksbank-prize-in-economic-sciences-in-memory-of-alfred-nobel-1969-2007/",
        "source_note": "Original GSN plain-English explanation informed by Nobel-recognised research on asymmetric information. This is not a quotation and does not claim that evidence removes all risk.",
        "evidence_level": "economic_theory",
        "confidence_level": "high",
    },
    {
        "public_id": "MW-ECON-BEHAVIOUR-EASY-CHOICE-001",
        "title": "Make The Helpful Choice Easier",
        "principle": "People do not always follow a good plan when the useful action is difficult to remember or complete.",
        "short_message": "Make the helpful choice easier before willpower is tested.",
        "explanation": "People are more likely to do a useful task when the task is easy to see and easy to start.",
        "business_application": "Reduce one unnecessary step between the customer or worker and the useful action.",
        "community_application": "Use reminders and simple choices to support a member without taking the decision away from them.",
        "leadership_application": "Improve the path before blaming the person for every missed action.",
        "action_prompt": "Remove one avoidable step from the next useful action.",
        "warning": "A nudge should help understanding and choice; it should not hide terms or manipulate people.",
        "when_to_apply": "Use when a useful action is repeatedly forgotten, delayed, or abandoned.",
        "when_not_to_apply": "Do not use design pressure to manufacture consent or a financial commitment.",
        "category": "Operating",
        "subcategory": "behavioural-economics",
        "behaviour_tags": ["choice-design", "follow-through", "economic-theory"],
        "context_tags": ["behaviour", "small-business", "community"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Focus Commitments", "Onboarding", "Market Wisdom"],
        "source_type": "research_field",
        "source_title": "Richard H. Thaler's contributions to behavioural economics",
        "source_url": "https://www.nobelprize.org/uploads/2018/06/press-43.pdf",
        "source_note": "Original GSN lesson informed by Nobel-recognised research on limited rationality, self-control, social preferences, and choice design. This is not a quotation.",
        "evidence_level": "economic_theory",
        "confidence_level": "high",
    },
    {
        "public_id": "MW-ECON-OPPORTUNITY-COST-001",
        "title": "Remember What You Give Up",
        "principle": "Using time or money for one choice means another useful option must wait.",
        "short_message": "When you spend time or money on one thing, you cannot use it for something else at the same time.",
        "explanation": "Before you choose, think about the best thing you will have to delay or leave behind.",
        "business_application": "Compare the chosen purchase or task with the best useful alternative it will delay.",
        "community_application": "Let members see what a shared project may postpone before they commit resources.",
        "leadership_application": "State both the chosen benefit and the strongest alternative being set aside.",
        "action_prompt": "Name the best alternative you will delay before spending the money or time.",
        "warning": "Opportunity cost helps comparison; it does not reduce every decision to money.",
        "when_to_apply": "Use before a purchase, project, deadline, or commitment that consumes scarce time or cash.",
        "when_not_to_apply": "Do not use it to undervalue safety, dignity, care, or an urgent human need.",
        "category": "Finance",
        "subcategory": "opportunity-cost",
        "behaviour_tags": ["trade-off", "choice", "economic-theory"],
        "context_tags": ["finance", "planning", "small-business"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Community Finance", "Focus Commitments", "Shop Diaries"],
        "source_type": "research_field",
        "source_title": "Opportunity cost in World Bank economic analysis guidance",
        "source_url": "https://ppp.worldbank.org/sites/default/files/2022-05/handbook-for-economic-analysis-of-water-supply-projects.pdf",
        "source_note": "Original GSN plain-English adaptation of the established opportunity-cost principle. This is not a quotation or a complete project appraisal method.",
        "evidence_level": "economic_theory",
        "confidence_level": "high",
    },
    {
        "public_id": "MW-GSN-MOTIVATION-SMALL-FINISH-001",
        "title": "Finish One Useful Step",
        "principle": "Progress becomes easier to trust when a useful step is small enough to finish and record.",
        "short_message": "A small useful step finished today is stronger than a perfect plan that never starts.",
        "explanation": "Finishing one honest step helps you feel able to continue and makes tomorrow's next step easier to see.",
        "business_application": "Turn the next large plan into one call, record, photo, delivery, or customer follow-up.",
        "community_application": "Encourage visible progress without shaming a member whose circumstances slow them down.",
        "leadership_application": "Ask what support would make the next useful step possible.",
        "action_prompt": "Choose one useful step you can finish and record today.",
        "warning": "Motivation should not hide a missing tool, unsafe condition, or need for practical support.",
        "when_to_apply": "Use when a person understands the goal but feels stuck by the size of the work.",
        "when_not_to_apply": "Do not use encouragement as a substitute for resources, safety, or fair opportunity.",
        "category": "Work",
        "subcategory": "gsn-motivational-guidance",
        "behaviour_tags": ["encouragement", "small-step", "motivational-guidance"],
        "context_tags": ["progress", "work", "small-business"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Focus Commitments", "Market Wisdom", "Dashboard"],
        "source_type": "general_practical_wisdom",
        "source_title": "Original GSN guidance",
        "source_url": "",
        "source_note": "Original GSN motivational guidance. It is not attributed to a book, proverb, or named thinker.",
        "evidence_level": "practical",
        "confidence_level": "medium",
    },
]

REVIEWED_CONTEXT_WISDOM_PUBLIC_IDS = frozenset(
    {
        "MW-ROOTS-WEST-AFRICA-ACTION-001",
        "MW-ROOTS-WEST-AFRICA-RISK-001",
        "MW-ROOTS-EQUIANO-REINVEST-001",
        "MW-REGION-EAST-AFRICA-DIGITAL-RECORD-001",
        "MW-REGION-SOUTH-ASIA-MICROBUSINESS-001",
        "MW-REGION-JAPAN-LEAN-STOCK-001",
        "MW-ECON-COOPERATIVE-RULES-001",
        "MW-ECON-INFORMATION-GAP-001",
        "MW-ECON-BEHAVIOUR-EASY-CHOICE-001",
        "MW-ECON-OPPORTUNITY-COST-001",
        "MW-GSN-MOTIVATION-SMALL-FINISH-001",
    }
)
REVIEWED_CONTEXT_WISDOM_WEEKDAYS_UTC = frozenset({1, 3, 6})

PILOT_WISDOM_DOMAIN_SEEDS: List[Dict[str, Any]] = [
    {
        "code": "TRUST",
        "category": "Trust",
        "subcategory": "visible-evidence",
        "scenario": "trust decision",
        "business_area": "trade check",
        "community_area": "member support",
        "leadership_area": "risk review",
        "module": "TrustSlip",
        "source_title": "trust and cooperation practice",
        "behaviour_tags": ["verification", "visible-record", "decision-support"],
        "context_tags": ["trust", "trade", "community"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["TrustSlip", "Trust Passport", "Trust Events"],
    },
    {
        "code": "REPAYMENT",
        "category": "Repayment",
        "subcategory": "repayment-discipline",
        "scenario": "repayment plan",
        "business_area": "loan support",
        "community_area": "contribution circle",
        "leadership_area": "repayment review",
        "module": "Loans",
        "source_title": "repayment discipline practice",
        "behaviour_tags": ["repayment", "follow-through", "support"],
        "context_tags": ["loan", "finance", "community"],
        "audience_tags": ["borrower", "supporter", "leader"],
        "related_gsn_modules": ["Loans", "Community Finance", "Focus Commitments"],
    },
    {
        "code": "SAVINGS",
        "category": "Savings",
        "subcategory": "capital-habit",
        "scenario": "savings habit",
        "business_area": "working capital",
        "community_area": "rotating contribution",
        "leadership_area": "member readiness",
        "module": "Community Finance",
        "source_title": "small business cash discipline",
        "behaviour_tags": ["savings", "capital", "discipline"],
        "context_tags": ["finance", "rosca", "member-readiness"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Community Finance", "ROSCA", "Dashboard"],
    },
    {
        "code": "MERCHANT",
        "category": "Merchant behaviour",
        "subcategory": "shop-reliability",
        "scenario": "shop promise",
        "business_area": "customer order",
        "community_area": "trusted commerce",
        "leadership_area": "merchant oversight",
        "module": "Marketplace",
        "source_title": "merchant reliability practice",
        "behaviour_tags": ["shop", "customer-update", "delivery"],
        "context_tags": ["marketplace", "shop", "trade"],
        "audience_tags": ["merchant", "seller", "leader"],
        "related_gsn_modules": ["Marketplace", "Shop Diaries", "Spotlight"],
    },
    {
        "code": "DELIVERY",
        "category": "Delivery",
        "subcategory": "order-follow-through",
        "scenario": "delivery commitment",
        "business_area": "pickup or dispatch",
        "community_area": "buyer confidence",
        "leadership_area": "service review",
        "module": "Shop Diaries",
        "source_title": "delivery and service operations practice",
        "behaviour_tags": ["delivery", "timeline", "service"],
        "context_tags": ["shop", "service", "marketplace"],
        "audience_tags": ["merchant", "member", "leader"],
        "related_gsn_modules": ["Shop Diaries", "Marketplace", "Trust Events"],
    },
    {
        "code": "DEMAND",
        "category": "Demand",
        "subcategory": "request-clarity",
        "scenario": "demand request",
        "business_area": "buyer request",
        "community_area": "shared opportunity",
        "leadership_area": "market signal review",
        "module": "DemandBox",
        "source_title": "market demand discovery practice",
        "behaviour_tags": ["demand", "request", "opportunity"],
        "context_tags": ["marketplace", "buyer", "opportunity"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["DemandBox", "Marketplace", "Community Home"],
    },
    {
        "code": "SPOTLIGHT",
        "category": "Spotlight",
        "subcategory": "visibility-discipline",
        "scenario": "visibility request",
        "business_area": "promotion",
        "community_area": "community attention",
        "leadership_area": "spotlight review",
        "module": "Spotlight",
        "source_title": "responsible promotion practice",
        "behaviour_tags": ["spotlight", "visibility", "evidence"],
        "context_tags": ["marketing", "shop", "community"],
        "audience_tags": ["merchant", "leader", "admin"],
        "related_gsn_modules": ["Spotlight", "Marketplace", "Shop Control"],
    },
    {
        "code": "GOVERNANCE",
        "category": "Governance",
        "subcategory": "decision-boundary",
        "scenario": "community decision",
        "business_area": "admin action",
        "community_area": "member confidence",
        "leadership_area": "approval path",
        "module": "Admin",
        "source_title": "community governance practice",
        "behaviour_tags": ["review", "approval", "responsibility"],
        "context_tags": ["governance", "admin", "community"],
        "audience_tags": ["leader", "admin", "member"],
        "related_gsn_modules": ["Admin", "Community Domain", "Trust Events"],
    },
    {
        "code": "ONBOARDING",
        "category": "Onboarding",
        "subcategory": "entry-readiness",
        "scenario": "member entry",
        "business_area": "first setup",
        "community_area": "welcome path",
        "leadership_area": "membership review",
        "module": "Entry",
        "source_title": "membership onboarding practice",
        "behaviour_tags": ["entry", "membership", "setup"],
        "context_tags": ["onboarding", "community", "identity"],
        "audience_tags": ["new-member", "leader", "admin"],
        "related_gsn_modules": ["Entry", "Community Home", "Profile"],
    },
    {
        "code": "IDENTITY",
        "category": "Identity",
        "subcategory": "identity-evidence",
        "scenario": "identity record",
        "business_area": "verified contact",
        "community_area": "member recognition",
        "leadership_area": "identity review",
        "module": "CCI",
        "source_title": "identity and verification practice",
        "behaviour_tags": ["identity", "verification", "profile"],
        "context_tags": ["identity", "trust", "membership"],
        "audience_tags": ["member", "leader", "admin"],
        "related_gsn_modules": ["CCI", "Profile", "Trust Passport"],
    },
    {
        "code": "SUPPORT",
        "category": "Support",
        "subcategory": "support-readiness",
        "scenario": "support request",
        "business_area": "help request",
        "community_area": "mutual support",
        "leadership_area": "support approval",
        "module": "Community Home",
        "source_title": "mutual aid and support practice",
        "behaviour_tags": ["support", "request", "follow-up"],
        "context_tags": ["community", "loan", "member"],
        "audience_tags": ["member", "supporter", "leader"],
        "related_gsn_modules": ["Community Home", "Loans", "Focus Commitments"],
    },
    {
        "code": "DISPUTE",
        "category": "Dispute resolution",
        "subcategory": "repair-path",
        "scenario": "dispute record",
        "business_area": "customer concern",
        "community_area": "relationship repair",
        "leadership_area": "resolution review",
        "module": "Trust Events",
        "source_title": "conflict resolution practice",
        "behaviour_tags": ["dispute", "repair", "resolution"],
        "context_tags": ["trade", "governance", "trust"],
        "audience_tags": ["member", "merchant", "leader"],
        "related_gsn_modules": ["Trust Events", "Marketplace", "Admin"],
    },
]

PILOT_WISDOM_MOVE_SEEDS: List[Dict[str, Any]] = [
    {
        "code": "RECORD",
        "title": "Write It Down First",
        "focus": "record",
        "principle": "A {scenario} improves when the record is written before memory starts doing the work.",
        "short_message": "Before you make another promise, write down what happened with the {scenario}.",
        "explanation": "This gives everyone the same facts. It also helps you remember what was agreed.",
        "business_application": "Attach the date, person, amount, item, or next step to the {business_area} before moving forward.",
        "community_application": "Let the {community_area} see the agreed fact without exposing private details.",
        "leadership_application": "Use the {leadership_area} to ask what is recorded, not who can speak loudest.",
        "action_prompt": "Open {module} and write down one missing fact before you continue.",
        "warning": "A record helps judgement; it does not replace human review.",
        "when_to_apply": "Use when facts may be forgotten, retold, or mixed with emotion.",
        "when_not_to_apply": "Do not record private details that the decision does not need.",
        "move_tags": ["record", "evidence", "memory"],
    },
    {
        "code": "CAPACITY",
        "title": "Promise Only What You Can Do",
        "focus": "capacity",
        "principle": "A {scenario} is stronger when the promise matches the capacity that can actually carry it.",
        "short_message": "Make the {scenario} promise small enough for you to keep.",
        "explanation": "Look at the time, money, stock, and help you truly have. A smaller promise you keep is better than a big promise you break.",
        "business_application": "Size the {business_area} around available stock, cash, time, and ordinary pressure.",
        "community_application": "Help the {community_area} support a promise that can survive the week.",
        "leadership_application": "Use the {leadership_area} to check capacity before approving commitment.",
        "action_prompt": "Write down the time, money, stock, or help you have before you promise more.",
        "warning": "Ambition is useful only when it is carried by a workable plan.",
        "when_to_apply": "Use before borrowing, accepting orders, joining contributions, or setting deadlines.",
        "when_not_to_apply": "Do not use capacity language to dismiss a member who needs guidance.",
        "move_tags": ["capacity", "planning", "commitment"],
    },
    {
        "code": "UPDATE",
        "title": "Tell People What Is Happening",
        "focus": "update",
        "principle": "A {scenario} loses less trust when people receive a clear update before silence becomes the story.",
        "short_message": "Tell people what is happening with the {scenario} before they have to ask you again.",
        "explanation": "A short honest update stops people from guessing. Tell them what changed and what you will do next.",
        "business_application": "Tell the {business_area} what changed, what is still true, and what happens next.",
        "community_application": "Let the {community_area} see progress without turning delay into public noise.",
        "leadership_application": "Use the {leadership_area} to separate a late update from repeated avoidance.",
        "action_prompt": "Use {module} to send one short update today.",
        "warning": "An update must be specific enough to be useful.",
        "when_to_apply": "Use when timing, stock, evidence, payment, or approval has changed.",
        "when_not_to_apply": "Do not use vague updates to hide a known unresolved issue.",
        "move_tags": ["update", "timing", "follow-up"],
    },
    {
        "code": "TIMING",
        "title": "Do Not Rush The Next Step",
        "focus": "timing",
        "principle": "A {scenario} works better when the next step respects timing instead of forcing speed.",
        "short_message": "Do not rush the next {scenario} step. First check what you know and what is still missing.",
        "explanation": "A good idea can still fail when you act too soon. It is fine to wait until the important facts are clear.",
        "business_application": "Move the {business_area} when the buyer, seller, stock, or payment state is clear.",
        "community_application": "Help the {community_area} avoid rushing a promise that needs one more fact.",
        "leadership_application": "Use the {leadership_area} to decide whether to act now, wait, or request evidence.",
        "action_prompt": "Choose one answer for the next step: do it now, do it later, or wait for one missing fact.",
        "warning": "Waiting should have an owner and a time, or it becomes drift.",
        "when_to_apply": "Use when urgency is high but the decision still needs a clean next step.",
        "when_not_to_apply": "Do not delay urgent safety, care, or protection decisions.",
        "move_tags": ["timing", "decision", "evidence"],
    },
    {
        "code": "REVIEW",
        "title": "Check What Keeps Happening",
        "focus": "pattern",
        "principle": "A {scenario} becomes easier to improve when repeated behaviour is reviewed as a pattern.",
        "short_message": "Before you decide, check whether the same {scenario} problem has happened before.",
        "explanation": (
            "One record can mislead you. Three records help you see if the same problem "
            "keeps happening, so you know what to fix first."
        ),
        "business_application": "Compare the {business_area} with earlier dates, updates, and outcomes.",
        "community_application": "Let the {community_area} learn from the pattern without labelling the person.",
        "leadership_application": "Use the {leadership_area} to decide whether the pattern needs guidance or a boundary.",
        "action_prompt": "Open {module} and check the last three times this happened.",
        "warning": "A pattern describes behaviour; it is not a character label.",
        "when_to_apply": "Use when the same issue appears more than once.",
        "when_not_to_apply": "Do not stretch a pattern from thin or unrelated evidence.",
        "move_tags": ["pattern", "review", "behaviour"],
    },
    {
        "code": "SMALL",
        "title": "Start With One Small Step",
        "focus": "small-step",
        "principle": "A {scenario} gains momentum when the next step is small enough to finish today.",
        "short_message": "Choose one small {scenario} job you can finish today.",
        "explanation": "Big plans can feel hard. One finished job shows you what works and makes the next step easier to see.",
        "business_application": "Turn the {business_area} into one message, record, delivery, payment, or confirmation.",
        "community_application": "Help the {community_area} support progress that can be seen quickly.",
        "leadership_application": "Use the {leadership_area} to assign the smallest useful next owner.",
        "action_prompt": "Open {module}, choose one small job, and write down when you will finish it.",
        "warning": "Small steps still need to point toward the real problem.",
        "when_to_apply": "Use when a member is stuck, overloaded, or avoiding a large task.",
        "when_not_to_apply": "Do not shrink a decision that needs a firm boundary.",
        "move_tags": ["small-step", "progress", "focus"],
    },
    {
        "code": "BOUNDARY",
        "title": "Say Clearly Where The Limit Is",
        "focus": "boundary",
        "principle": "A {scenario} protects trust when the boundary is clear before more value is committed.",
        "short_message": "Before you give more help with the {scenario}, say clearly what you can and cannot do.",
        "explanation": "A clear limit helps everyone know what is allowed and what must happen next. This can prevent anger and confusion.",
        "business_application": "State the limit for the {business_area}: amount, time, item, access, or evidence.",
        "community_application": "Let the {community_area} understand the rule without exposing private detail.",
        "leadership_application": "Use the {leadership_area} to make the boundary fair, specific, and reviewable.",
        "action_prompt": "Use {module} to write the limit and when you will check it again.",
        "warning": "A boundary should guide conduct, not punish identity.",
        "when_to_apply": "Use when extra value, access, support, or visibility could increase risk.",
        "when_not_to_apply": "Do not use a boundary to avoid a necessary conversation.",
        "move_tags": ["boundary", "risk", "review"],
    },
    {
        "code": "FOLLOWUP",
        "title": "Tell People How It Ended",
        "focus": "follow-up",
        "principle": "A {scenario} strengthens trust when the final follow-up is not left floating.",
        "short_message": "When the {scenario} is finished or delayed, tell the people involved what happened.",
        "explanation": "People should not have to guess whether the work ended, changed, or needs another step.",
        "business_application": "Confirm whether the {business_area} finished, changed, or needs another step.",
        "community_application": "Let the {community_area} see the outcome without chasing old uncertainty.",
        "leadership_application": "Use the {leadership_area} to keep unresolved items from becoming invisible.",
        "action_prompt": "Open {module} and add one short note saying what happened and what comes next.",
        "warning": "A loop is not closed until the result is clear enough for the next person.",
        "when_to_apply": "Use after payment, delivery, support, approval, review, or repair.",
        "when_not_to_apply": "Do not mark closed when the affected person has not received the needed update.",
        "move_tags": ["follow-up", "outcome", "closure"],
    },
    {
        "code": "REPAIR",
        "title": "Fix Problems Early",
        "focus": "repair",
        "principle": "A {scenario} recovers faster when repair begins before the issue becomes part of community memory.",
        "short_message": "If something went wrong with the {scenario}, start fixing it while everyone still remembers what happened.",
        "explanation": "A quick honest response can stop a small problem from becoming a bigger loss of trust.",
        "business_application": "Offer the {business_area} a clear correction, timeline, replacement, or next review.",
        "community_application": "Help the {community_area} protect relationship value while facts are checked.",
        "leadership_application": "Use the {leadership_area} to track repair without turning it into public blame.",
        "action_prompt": "Use {module} to write the first fix and the name of the person who will do it.",
        "warning": "Repair requires action; explanation alone is not enough.",
        "when_to_apply": "Use after missed timing, wrong item, unclear support, or a broken expectation.",
        "when_not_to_apply": "Do not use repair language to erase evidence that still matters.",
        "move_tags": ["repair", "resolution", "relationship"],
    },
    {
        "code": "NEXT",
        "title": "Choose Who Will Do The Next Job",
        "focus": "next-owner",
        "principle": "A {scenario} moves with less confusion when the next owner is visible.",
        "short_message": "Choose the person who will do the next {scenario} job.",
        "explanation": "Work moves more easily when one person knows the job is theirs and knows when it should be done.",
        "business_application": "Attach the {business_area} to one person, one time, and one expected result.",
        "community_application": "Let the {community_area} know where progress should come from next.",
        "leadership_application": "Use the {leadership_area} to prevent shared responsibility from becoming no responsibility.",
        "action_prompt": "Open {module}, write the person's name, and add the time the job should be finished.",
        "warning": "Ownership should clarify responsibility, not isolate blame.",
        "when_to_apply": "Use when many people know the issue but nobody owns the next action.",
        "when_not_to_apply": "Do not assign ownership to someone without the authority or information to act.",
        "move_tags": ["owner", "responsibility", "next-step"],
    },
]


def _pilot_wisdom_entry(domain: Dict[str, Any], move: Dict[str, Any]) -> Dict[str, Any]:
    values = {**domain, **move}
    return {
        "public_id": f"MW-PILOT-{domain['code']}-{move['code']}",
        "title": move["title"],
        "principle": move["short_message"].format(**values),
        "short_message": move["short_message"].format(**values),
        "explanation": move["explanation"].format(**values),
        "business_application": move["business_application"].format(**values),
        "community_application": move["community_application"].format(**values),
        "leadership_application": move["leadership_application"].format(**values),
        "action_prompt": move["action_prompt"].format(**values),
        "warning": move["warning"],
        "when_to_apply": move["when_to_apply"],
        "when_not_to_apply": move["when_not_to_apply"],
        "category": domain["category"],
        "subcategory": f"{domain['subcategory']}-{move['focus']}",
        "behaviour_tags": [*domain["behaviour_tags"], *move["move_tags"]],
        "context_tags": domain["context_tags"],
        "audience_tags": domain["audience_tags"],
        "related_gsn_modules": domain["related_gsn_modules"],
        "source_type": "general_practical_wisdom",
        "source_title": domain["source_title"],
        "source_note": "Curated pilot Market Wisdom library; wording is original GSN guidance.",
        "evidence_level": "practical",
        "confidence_level": "medium",
        "ethical_risk_level": "low",
        "sensitivity_level": "low",
    }


SEED_WISDOM_ENTRIES.extend(
    _pilot_wisdom_entry(domain, move)
    for domain in PILOT_WISDOM_DOMAIN_SEEDS
    for move in PILOT_WISDOM_MOVE_SEEDS
)

for seed_payload in SEED_WISDOM_ENTRIES:
    seed_payload["version"] = MARKET_WISDOM_SEED_COPY_VERSION


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _safe_str(value: Any) -> str:
    return str(value or "").strip()


def _safe_list(value: Any) -> List[str]:
    if value is None:
        return []
    if isinstance(value, list):
        return [_safe_str(item) for item in value if _safe_str(item)]
    if isinstance(value, tuple) or isinstance(value, set):
        return [_safe_str(item) for item in value if _safe_str(item)]
    text = _safe_str(value)
    if not text:
        return []
    return [part.strip() for part in re.split(r"[,|]", text) if part.strip()]


def _json_list(value: Any) -> str:
    return json.dumps(_safe_list(value), ensure_ascii=True, sort_keys=True)


def _read_json_list(value: Any) -> List[str]:
    text = _safe_str(value)
    if not text:
        return []
    try:
        raw = json.loads(text)
    except Exception:
        return []
    return _safe_list(raw)


def _json_choices(value: Any) -> str:
    if not isinstance(value, list):
        return "[]"
    choices = []
    for item in value:
        if not isinstance(item, dict):
            continue
        choice_id = _safe_str(item.get("id"))
        label = _safe_str(item.get("label"))
        if choice_id and label:
            choices.append({"id": choice_id, "label": label})
    return json.dumps(choices, ensure_ascii=True, sort_keys=True)


def _read_json_choices(value: Any) -> List[Dict[str, str]]:
    text = _safe_str(value)
    if not text:
        return []
    try:
        raw = json.loads(text)
    except Exception:
        return []
    if not isinstance(raw, list):
        return []
    return [
        {"id": _safe_str(item.get("id")), "label": _safe_str(item.get("label"))}
        for item in raw
        if isinstance(item, dict) and _safe_str(item.get("id")) and _safe_str(item.get("label"))
    ]


def _normalise_text(value: Any) -> str:
    text = _safe_str(value).lower()
    text = re.sub(r"[^a-z0-9\s]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _combined_entry_text(payload: Dict[str, Any]) -> str:
    parts = [
        payload.get("title"),
        payload.get("principle"),
        payload.get("short_message"),
        payload.get("explanation"),
        payload.get("business_application"),
        payload.get("community_application"),
        payload.get("leadership_application"),
        payload.get("action_prompt"),
        payload.get("warning"),
        payload.get("story"),
        payload.get("case_status"),
        payload.get("decision_prompt"),
        payload.get("outcome"),
        payload.get("mechanism"),
        payload.get("proof_next_week"),
    ]
    return " ".join(_safe_str(part) for part in parts if _safe_str(part))


def originality_hash_for_payload(payload: Dict[str, Any]) -> str:
    normalised = _normalise_text(
        " ".join(
            [
                _safe_str(payload.get("principle")),
                _safe_str(payload.get("short_message")),
                _safe_str(payload.get("action_prompt")),
            ]
        )
    )
    return hashlib.sha256(normalised.encode("utf-8")).hexdigest()


def semantic_fingerprint_for_payload(payload: Dict[str, Any]) -> str:
    words = [
        word
        for word in _normalise_text(_combined_entry_text(payload)).split()
        if len(word) > 2 and word not in STOP_WORDS
    ]
    return " ".join(sorted(set(words)))


def semantic_similarity(left: str, right: str) -> float:
    left_set = {word for word in _safe_str(left).split() if word}
    right_set = {word for word in _safe_str(right).split() if word}
    if not left_set or not right_set:
        return 0.0
    return len(left_set & right_set) / float(len(left_set | right_set))


def _today_seed(day: Optional[datetime] = None) -> int:
    target = day or _now()
    today = target.astimezone(timezone.utc).strftime("%Y-%m-%d")
    digest = hashlib.sha256(today.encode("utf-8")).hexdigest()
    return int(digest[:8], 16)


def _reviewed_context_wisdom_is_due(day: Optional[datetime] = None) -> bool:
    target = day or _now()
    return (
        target.astimezone(timezone.utc).weekday()
        in REVIEWED_CONTEXT_WISDOM_WEEKDAYS_UTC
    )


def _select_reviewed_context_wisdom_entry(
    entries: Iterable[MarketWisdomEntry],
    *,
    day: Optional[datetime] = None,
) -> Optional[MarketWisdomEntry]:
    reviewed_entries = sorted(
        [
            entry
            for entry in entries
            if entry.public_id in REVIEWED_CONTEXT_WISDOM_PUBLIC_IDS
        ],
        key=lambda entry: entry.public_id,
    )
    if not reviewed_entries:
        return None
    target = (day or _now()).astimezone(timezone.utc)
    return reviewed_entries[target.date().toordinal() % len(reviewed_entries)]


def _select_daily_market_wisdom_entry(
    entries: Iterable[MarketWisdomEntry],
    *,
    day: Optional[datetime] = None,
) -> Optional[MarketWisdomEntry]:
    ordered_entries = sorted(
        list(entries),
        key=lambda entry: _safe_str(getattr(entry, "public_id", "")),
    )
    if not ordered_entries:
        return None

    if _reviewed_context_wisdom_is_due(day):
        reviewed_entry = _select_reviewed_context_wisdom_entry(ordered_entries, day=day)
        if reviewed_entry is not None:
            return reviewed_entry

    target_index = _today_seed(day) % len(ordered_entries)
    return ordered_entries[target_index]


def _legacy_daily_market_wisdom() -> Dict[str, str]:
    idx = _today_seed() % len(LEGACY_INSIGHTS)
    return {
        "date": _now().strftime("%Y-%m-%d"),
        "text": LEGACY_INSIGHTS[idx],
        "source": "GSN Market Wisdom",
    }


def _source_attribution(entry: MarketWisdomEntry) -> str:
    source_type = _safe_str(entry.source_type)
    title = _safe_str(entry.source_title)
    author = _safe_str(entry.source_author)

    if source_type == "named_source" and title and author:
        return f"Inspired by {title}, {author}"
    if source_type == "named_source" and title:
        return f"Source context: {title}"
    if source_type == "research_field" and title:
        return f"Source context: {title}"
    if title:
        return f"Source context: {title}"
    return "Source context: General practical wisdom"


def _legacy_department_for_entry(entry: MarketWisdomEntry) -> Dict[str, str]:
    primary_text = _normalise_text(
        " ".join(
            [
                _safe_str(getattr(entry, "category", None)),
                _safe_str(getattr(entry, "subcategory", None)),
                _safe_str(getattr(entry, "title", None)),
            ]
        )
    )
    text = _normalise_text(
        " ".join(
            [
                _safe_str(getattr(entry, "category", None)),
                _safe_str(getattr(entry, "subcategory", None)),
                _safe_str(getattr(entry, "title", None)),
                *(_read_json_list(getattr(entry, "behaviour_tags_json", None))),
                *(_read_json_list(getattr(entry, "context_tags_json", None))),
                *(_read_json_list(getattr(entry, "related_gsn_modules_json", None))),
            ]
        )
    )
    department_markers = (
        (
            "economics-finance",
            (
                "finance", "saving", "repayment", "loan", "money", "capital",
                "pricing", "contribution", "rosca", "economic", "borrowing",
            ),
        ),
        (
            "leadership-management",
            (
                "governance", "leadership", "management", "admin", "approval",
                "responsibility", "negotiation", "team", "oversight",
            ),
        ),
        (
            "psychology-personal-growth",
            (
                "psychology", "habit", "discipline", "confidence", "resilience",
                "motivation", "self control", "self mastery", "focus", "commitment",
            ),
        ),
        (
            "community-society-values",
            (
                "community", "trust", "identity", "support", "ethics", "values",
                "society", "culture", "faith", "religion", "membership", "dispute",
                "relationship", "cooperation", "onboarding",
            ),
        ),
    )
    department_key: Optional[str] = None
    for candidate_key, markers in department_markers:
        if any(marker in primary_text for marker in markers):
            department_key = candidate_key
            break
    if department_key is None:
        for candidate_key, markers in department_markers:
            if any(marker in text for marker in markers):
                department_key = candidate_key
                break
    department_key = department_key or "business-enterprise"
    return next(
        department for department in LEGACY_DEPARTMENTS if department["key"] == department_key
    )


def _legacy_source_stream_for_entry(entry: MarketWisdomEntry) -> Dict[str, str]:
    source_type = _safe_str(getattr(entry, "source_type", None))
    source_text = _normalise_text(
        " ".join(
            [
                _safe_str(getattr(entry, "source_title", None)),
                _safe_str(getattr(entry, "source_author", None)),
                _safe_str(getattr(entry, "source_note", None)),
                _safe_str(getattr(entry, "title", None)),
            ]
        )
    )
    if source_type == "gsn_activity":
        key = "gsn-activity"
    elif source_type == "faith_tradition" or any(
        marker in source_text
        for marker in ("faith", "religion", "scripture", "bible", "quran", "torah")
    ):
        key = "faith-wisdom"
    elif source_type == "cultural_tradition" or any(
        marker in source_text
        for marker in ("proverb", "tradition", "traditional", "cultural", "oral wisdom")
    ):
        key = "cultural-wisdom"
    elif source_type == "research_field":
        key = "research-knowledge"
    else:
        key = "practical-knowledge"
    return {"key": key, "name": LEGACY_SOURCE_STREAMS[key]}


def _legacy_structure(entry: MarketWisdomEntry) -> Dict[str, Any]:
    return {
        "product_name": "Legacy",
        "tagline": "Bridging the Gap",
        "department": _legacy_department_for_entry(entry),
        "source_stream": _legacy_source_stream_for_entry(entry),
        "topic": _safe_str(getattr(entry, "category", None)) or "General",
        "subtopic": _safe_str(getattr(entry, "subcategory", None)) or None,
    }


def _public_market_wisdom_explanation(entry: MarketWisdomEntry) -> str:
    explanation = _safe_str(entry.explanation)
    return MARKET_WISDOM_PUBLIC_COPY_REPLACEMENTS.get(explanation, explanation)


def _market_wisdom_action_reason(entry: MarketWisdomEntry) -> str:
    override = MARKET_WISDOM_ACTION_REASON_OVERRIDES.get(_safe_str(entry.public_id))
    if override:
        return override
    explanation = _public_market_wisdom_explanation(entry)
    if explanation:
        return explanation
    when_to_apply = _safe_str(entry.when_to_apply)
    if when_to_apply:
        return when_to_apply
    return "This helps you turn the lesson into one clear action you can check."


def public_market_wisdom_entry(entry: MarketWisdomEntry, *, why_selected: Optional[str] = None) -> Dict[str, Any]:
    attribution = _source_attribution(entry)
    text = _safe_str(entry.short_message) or _safe_str(entry.principle)
    return {
        "public_id": entry.public_id,
        "content_version": int(entry.version or 1),
        "title": entry.title,
        "principle": entry.principle,
        "short_message": text,
        "text": text,
        "explanation": _public_market_wisdom_explanation(entry),
        "story": getattr(entry, "story", None),
        "why_it_may_matter_now": why_selected or entry.when_to_apply,
        "case_status": getattr(entry, "case_status", None),
        "decision_prompt": getattr(entry, "decision_prompt", None),
        "decision_choices": _read_json_choices(getattr(entry, "decision_choices_json", None)),
        "outcome": getattr(entry, "outcome", None),
        "mechanism": getattr(entry, "mechanism", None),
        "proof_next_week": getattr(entry, "proof_next_week", None),
        "completion_boundary": getattr(entry, "completion_boundary", None),
        "action_prompt": entry.action_prompt,
        "action_reason": _market_wisdom_action_reason(entry),
        "warning": entry.warning,
        "business_application": getattr(entry, "business_application", None),
        "community_application": getattr(entry, "community_application", None),
        "leadership_application": getattr(entry, "leadership_application", None),
        "when_to_apply": getattr(entry, "when_to_apply", None),
        "when_not_to_apply": getattr(entry, "when_not_to_apply", None),
        "category": entry.category,
        "subcategory": entry.subcategory,
        "source_attribution": attribution,
        "source": attribution,
        "confidence_level": entry.confidence_level,
        "evidence_level": entry.evidence_level,
        "legacy_structure": _legacy_structure(entry),
        "market_wisdom_entry": True,
    }


def admin_market_wisdom_entry(entry: MarketWisdomEntry) -> Dict[str, Any]:
    data = public_market_wisdom_entry(entry)
    data.update(
        {
            "id": entry.id,
            "business_application": entry.business_application,
            "community_application": entry.community_application,
            "leadership_application": entry.leadership_application,
            "when_to_apply": entry.when_to_apply,
            "when_not_to_apply": entry.when_not_to_apply,
            "behaviour_tags": _read_json_list(entry.behaviour_tags_json),
            "context_tags": _read_json_list(entry.context_tags_json),
            "audience_tags": _read_json_list(entry.audience_tags_json),
            "related_gsn_modules": _read_json_list(entry.related_gsn_modules_json),
            "source_type": entry.source_type,
            "source_title": entry.source_title,
            "source_author": entry.source_author,
            "source_year": entry.source_year,
            "source_url": entry.source_url,
            "source_note": entry.source_note,
            "ethical_risk_level": entry.ethical_risk_level,
            "sensitivity_level": entry.sensitivity_level,
            "originality_hash": entry.originality_hash,
            "semantic_fingerprint": entry.semantic_fingerprint,
            "generation_method": entry.generation_method,
            "generation_reason": entry.generation_reason,
            "validation": _safe_json_dict(entry.validation_json),
            "generated_at": entry.generated_at.isoformat() if entry.generated_at else None,
            "reviewed_at": entry.reviewed_at.isoformat() if entry.reviewed_at else None,
            "approved_at": entry.approved_at.isoformat() if entry.approved_at else None,
            "status": entry.status,
            "version": entry.version,
            "language": entry.language,
            "created_by": entry.created_by,
            "reviewed_by": entry.reviewed_by,
        }
    )
    return data


def _safe_json_dict(value: Any) -> Dict[str, Any]:
    text = _safe_str(value)
    if not text:
        return {}
    try:
        raw = json.loads(text)
    except Exception:
        return {}
    return raw if isinstance(raw, dict) else {}


def _find_or_create_source(db: Session, payload: Dict[str, Any]) -> Optional[MarketWisdomSource]:
    source_type = _safe_str(payload.get("source_type")) or "general_practical_wisdom"
    source_title = _safe_str(payload.get("source_title"))
    source_author = _safe_str(payload.get("source_author"))
    if not source_title and source_type == "general_practical_wisdom":
        source_title = "General practical wisdom"

    source = (
        db.query(MarketWisdomSource)
        .filter(MarketWisdomSource.source_type == source_type)
        .filter(MarketWisdomSource.source_title == (source_title or None))
        .filter(MarketWisdomSource.source_author == (source_author or None))
        .first()
    )
    if source:
        return source

    source = MarketWisdomSource(
        source_type=source_type,
        source_title=source_title or None,
        source_author=source_author or None,
        source_year=_safe_str(payload.get("source_year")) or None,
        source_url=_safe_str(payload.get("source_url")) or None,
        source_note=_safe_str(payload.get("source_note")) or None,
    )
    db.add(source)
    db.flush()
    return source


def validate_market_wisdom_payload(
    db: Session,
    payload: Dict[str, Any],
    *,
    exclude_public_id: Optional[str] = None,
) -> Dict[str, Any]:
    source_type = _safe_str(payload.get("source_type")) or "general_practical_wisdom"
    if source_type not in MARKET_WISDOM_SOURCE_TYPES:
        return {"ok": False, "reason": "Invalid source_type.", "status": "rejected"}

    if source_type == "named_source" and (
        not _safe_str(payload.get("source_title")) or not _safe_str(payload.get("source_author"))
    ):
        return {
            "ok": False,
            "reason": "Named source entries require source_title and source_author.",
            "status": "rejected",
        }

    if source_type in {"cultural_tradition", "faith_tradition", "gsn_activity"} and not _safe_str(
        payload.get("source_title")
    ):
        return {
            "ok": False,
            "reason": f"{source_type} entries require source_title.",
            "status": "rejected",
        }

    source_url = _safe_str(payload.get("source_url"))
    if source_url and not source_url.startswith(("https://", "http://")):
        return {"ok": False, "reason": "source_url must be a verified URL or omitted.", "status": "rejected"}

    required_fields = ["title", "principle", "short_message", "category"]
    missing = [field for field in required_fields if not _safe_str(payload.get(field))]
    if missing:
        return {"ok": False, "reason": f"Missing required fields: {', '.join(missing)}.", "status": "rejected"}

    combined = _normalise_text(_combined_entry_text(payload))
    blocked = sorted(marker for marker in PROHIBITED_MARKERS if marker in combined)
    character_judgement = sorted(marker for marker in CHARACTER_JUDGEMENT_MARKERS if marker in combined)
    if blocked:
        return {
            "ok": False,
            "reason": "Wisdom entry contains prohibited manipulation or harm language.",
            "status": "rejected",
            "blocked_terms": blocked,
        }
    if character_judgement:
        return {
            "ok": False,
            "reason": "Wisdom entry judges character instead of describing behaviour.",
            "status": "rejected",
            "blocked_terms": character_judgement,
        }

    mentor_text = _normalise_text(
        " ".join(_safe_str(payload.get(field)) for field in LEGACY_MENTOR_VISIBLE_FIELDS)
    )
    mentor_language_markers = sorted(
        marker
        for marker in LEGACY_MENTOR_LANGUAGE_MARKERS
        if _normalise_text(marker) in mentor_text
    )
    mentor_review_reasons: List[str] = []
    if mentor_language_markers:
        mentor_review_reasons.append("Replace computer-like reporting with plain mentor language.")
    if not _safe_str(payload.get("explanation")):
        mentor_review_reasons.append("Add a plain explanation of why the lesson matters.")
    if not _safe_str(payload.get("action_prompt")):
        mentor_review_reasons.append("Add one practical action the user can take now.")

    originality_hash = originality_hash_for_payload(payload)
    fingerprint = semantic_fingerprint_for_payload(payload)

    existing_q = db.query(MarketWisdomEntry)
    if exclude_public_id:
        existing_q = existing_q.filter(MarketWisdomEntry.public_id != exclude_public_id)

    exact_duplicate = existing_q.filter(MarketWisdomEntry.originality_hash == originality_hash).first()
    if exact_duplicate:
        return {
            "ok": False,
            "reason": "Exact duplicate wisdom principle.",
            "status": "rejected",
            "duplicate_public_id": exact_duplicate.public_id,
            "originality_hash": originality_hash,
            "semantic_fingerprint": fingerprint,
        }

    similar_entries: List[Dict[str, Any]] = []
    for entry in existing_q.limit(500).all():
        score = semantic_similarity(fingerprint, entry.semantic_fingerprint)
        if score >= 0.62:
            similar_entries.append(
                {
                    "public_id": entry.public_id,
                    "title": entry.title,
                    "similarity": round(score, 4),
                }
            )

    suggested_status = _safe_str(payload.get("status")) or "generated"
    if suggested_status not in MARKET_WISDOM_STATUSES:
        suggested_status = "generated"
    trusted_seed = _safe_str(payload.get("generation_method")) == "seeded_governed_library"
    if (similar_entries or mentor_review_reasons) and suggested_status == "approved" and not trusted_seed:
        suggested_status = "review_required"

    return {
        "ok": True,
        "status": suggested_status,
        "originality_hash": originality_hash,
        "semantic_fingerprint": fingerprint,
        "similar_entries": sorted(similar_entries, key=lambda item: item["similarity"], reverse=True)[:5],
        "mentor_language_markers": mentor_language_markers,
        "mentor_review_reasons": mentor_review_reasons,
        "requires_review": bool(similar_entries or mentor_review_reasons),
    }


def create_market_wisdom_entry(
    db: Session,
    payload: Dict[str, Any],
    *,
    actor: Optional[User] = None,
) -> MarketWisdomEntry:
    validation = validate_market_wisdom_payload(db, payload)
    if not validation.get("ok"):
        raise ValueError(_safe_str(validation.get("reason")) or "Wisdom entry failed validation.")

    source = _find_or_create_source(db, payload)
    status = _safe_str(validation.get("status")) or "generated"
    now = _now()
    entry = MarketWisdomEntry(
        public_id=_safe_str(payload.get("public_id")) or _public_id_for_payload(payload),
        title=_safe_str(payload.get("title")),
        principle=_safe_str(payload.get("principle")),
        short_message=_safe_str(payload.get("short_message")),
        explanation=_safe_str(payload.get("explanation")) or None,
        story=_safe_str(payload.get("story")) or None,
        business_application=_safe_str(payload.get("business_application")) or None,
        community_application=_safe_str(payload.get("community_application")) or None,
        leadership_application=_safe_str(payload.get("leadership_application")) or None,
        action_prompt=_safe_str(payload.get("action_prompt")) or None,
        warning=_safe_str(payload.get("warning")) or None,
        when_to_apply=_safe_str(payload.get("when_to_apply")) or None,
        when_not_to_apply=_safe_str(payload.get("when_not_to_apply")) or None,
        case_status=_safe_str(payload.get("case_status")) or None,
        decision_prompt=_safe_str(payload.get("decision_prompt")) or None,
        decision_choices_json=_json_choices(payload.get("decision_choices")),
        outcome=_safe_str(payload.get("outcome")) or None,
        mechanism=_safe_str(payload.get("mechanism")) or None,
        proof_next_week=_safe_str(payload.get("proof_next_week")) or None,
        completion_boundary=_safe_str(payload.get("completion_boundary")) or None,
        category=_safe_str(payload.get("category")) or "General",
        subcategory=_safe_str(payload.get("subcategory")) or None,
        behaviour_tags_json=_json_list(payload.get("behaviour_tags")),
        context_tags_json=_json_list(payload.get("context_tags")),
        audience_tags_json=_json_list(payload.get("audience_tags")),
        related_gsn_modules_json=_json_list(payload.get("related_gsn_modules")),
        source_id=getattr(source, "id", None),
        source_type=_safe_str(payload.get("source_type")) or "general_practical_wisdom",
        source_title=_safe_str(payload.get("source_title")) or None,
        source_author=_safe_str(payload.get("source_author")) or None,
        source_year=_safe_str(payload.get("source_year")) or None,
        source_url=_safe_str(payload.get("source_url")) or None,
        source_note=_safe_str(payload.get("source_note")) or None,
        evidence_level=_safe_str(payload.get("evidence_level")) or "practical",
        confidence_level=_safe_str(payload.get("confidence_level")) or "medium",
        ethical_risk_level=_safe_str(payload.get("ethical_risk_level")) or "low",
        sensitivity_level=_safe_str(payload.get("sensitivity_level")) or "low",
        originality_hash=_safe_str(validation.get("originality_hash")),
        semantic_fingerprint=_safe_str(validation.get("semantic_fingerprint")),
        generation_method=_safe_str(payload.get("generation_method")) or "admin_seeded",
        generation_reason=_safe_str(payload.get("generation_reason")) or None,
        validation_json=json.dumps(validation, ensure_ascii=True, sort_keys=True),
        generated_at=now if status in {"generated", "review_required", "approved"} else None,
        reviewed_at=now if status == "approved" else None,
        approved_at=now if status == "approved" else None,
        status=status,
        version=int(payload.get("version") or 1),
        language=_safe_str(payload.get("language")) or "en",
        created_by=getattr(actor, "id", None),
        reviewed_by=getattr(actor, "id", None) if status == "approved" else None,
        updated_at=now,
    )
    db.add(entry)
    db.flush()
    return entry


def _public_id_for_payload(payload: Dict[str, Any]) -> str:
    digest = originality_hash_for_payload(payload)[:12].upper()
    category = re.sub(r"[^A-Z0-9]+", "-", _safe_str(payload.get("category")).upper()).strip("-")
    return f"MW-{category or 'GENERAL'}-{digest}"


GOVERNED_SEED_COPY_FIELDS = (
    "title",
    "principle",
    "short_message",
    "explanation",
    "action_prompt",
)


def _sync_governed_seed_copy(entry: MarketWisdomEntry, payload: Dict[str, Any]) -> bool:
    desired_version = int(payload.get("version") or 1)
    if _safe_str(entry.generation_method) != "seeded_governed_library":
        return False
    if int(entry.version or 1) >= desired_version:
        return False

    for field in GOVERNED_SEED_COPY_FIELDS:
        value = _safe_str(payload.get(field))
        setattr(entry, field, value or None)

    validation = _safe_json_dict(entry.validation_json)
    validation.update(
        {
            "beginner_mentor_copy": True,
            "seed_copy_version": desired_version,
        }
    )
    entry.originality_hash = originality_hash_for_payload(payload)
    entry.semantic_fingerprint = semantic_fingerprint_for_payload(payload)
    entry.validation_json = json.dumps(validation, ensure_ascii=True, sort_keys=True)
    entry.version = desired_version
    entry.updated_at = _now()
    return True


def ensure_seed_market_wisdom(db: Session) -> None:
    seed_payloads_by_id = {
        _safe_str(payload.get("public_id")): payload
        for payload in SEED_WISDOM_ENTRIES
        if _safe_str(payload.get("public_id"))
    }
    existing_seed_entries = (
        db.query(MarketWisdomEntry)
        .filter(MarketWisdomEntry.public_id.in_(list(seed_payloads_by_id)))
        .all()
    )
    existing_public_ids = {entry.public_id for entry in existing_seed_entries}
    updated_count = sum(
        1
        for entry in existing_seed_entries
        if _sync_governed_seed_copy(entry, seed_payloads_by_id[entry.public_id])
    )
    missing_seed_payloads = [
        payload
        for public_id, payload in seed_payloads_by_id.items()
        if public_id not in existing_public_ids
    ]
    if not missing_seed_payloads and updated_count == 0:
        return

    approved_count = 0
    review_required_count = 0
    for payload in missing_seed_payloads:
        seeded = dict(payload)
        seeded["status"] = "approved"
        seeded["generation_method"] = "seeded_governed_library"
        seeded["generation_reason"] = "Curated governed Legacy mentor library."
        entry = create_market_wisdom_entry(db, seeded)
        if entry.status == "approved":
            approved_count += 1
        if entry.status == "review_required":
            review_required_count += 1

    run = MarketWisdomGenerationRun(
        run_type="seed",
        category="pilot-library",
        requested_count=len(missing_seed_payloads) + updated_count,
        generated_count=len(missing_seed_payloads),
        approved_count=approved_count + updated_count,
        review_required_count=review_required_count,
        rejected_count=0,
        stop_reason=(
            "Added missing curated entries and refreshed older governed seed copy; "
            "no automatic generation run."
        ),
        validation_summary_json=json.dumps(
            {
                "beginner_mentor_copy": True,
                "curated_pilot_library": True,
                "missing_seed_public_ids_only": True,
                "seed_copy_version": MARKET_WISDOM_SEED_COPY_VERSION,
                "seed_entry_count": len(SEED_WISDOM_ENTRIES),
                "updated_seed_count": updated_count,
                "source_policy": "metadata_and_general_context_only",
            },
            ensure_ascii=True,
            sort_keys=True,
        ),
    )
    db.add(run)
    db.commit()

def get_daily_market_wisdom(db: Optional[Session] = None) -> Dict[str, Any]:
    if db is None:
        return _legacy_daily_market_wisdom()

    ensure_seed_market_wisdom(db)
    entries = (
        db.query(MarketWisdomEntry)
        .filter(MarketWisdomEntry.status == "approved")
        .filter(MarketWisdomEntry.language == "en")
        .order_by(MarketWisdomEntry.public_id.asc())
        .all()
    )
    if not entries:
        return _legacy_daily_market_wisdom()

    entry = _select_daily_market_wisdom_entry(entries)
    if entry is None:
        return _legacy_daily_market_wisdom()
    public = public_market_wisdom_entry(entry)
    return {
        "date": _now().strftime("%Y-%m-%d"),
        "text": public["text"],
        "source": public["source"],
        **public,
    }


def list_market_wisdom_entries(
    db: Session,
    *,
    status: Optional[str] = None,
    category: Optional[str] = None,
    source: Optional[str] = None,
    limit: int = 100,
) -> Dict[str, Any]:
    ensure_seed_market_wisdom(db)
    q = db.query(MarketWisdomEntry)
    if _safe_str(status):
        q = q.filter(MarketWisdomEntry.status == _safe_str(status))
    if _safe_str(category):
        q = q.filter(MarketWisdomEntry.category == _safe_str(category))
    if _safe_str(source):
        needle = f"%{_safe_str(source)}%"
        q = q.filter(or_(MarketWisdomEntry.source_title.ilike(needle), MarketWisdomEntry.source_author.ilike(needle)))

    items = q.order_by(MarketWisdomEntry.created_at.desc()).limit(max(1, min(int(limit or 100), 250))).all()
    return {"ok": True, "items": [admin_market_wisdom_entry(entry) for entry in items]}


def update_market_wisdom_entry(
    db: Session,
    public_id: str,
    payload: Dict[str, Any],
    *,
    actor: Optional[User] = None,
) -> MarketWisdomEntry:
    ensure_seed_market_wisdom(db)
    entry = db.query(MarketWisdomEntry).filter(MarketWisdomEntry.public_id == public_id).first()
    if not entry:
        raise LookupError("Market Wisdom entry not found.")

    editable_fields = {
        "title",
        "principle",
        "short_message",
        "explanation",
        "story",
        "business_application",
        "community_application",
        "leadership_application",
        "action_prompt",
        "warning",
        "when_to_apply",
        "when_not_to_apply",
        "case_status",
        "decision_prompt",
        "outcome",
        "mechanism",
        "proof_next_week",
        "completion_boundary",
        "category",
        "subcategory",
        "source_type",
        "source_title",
        "source_author",
        "source_year",
        "source_url",
        "source_note",
        "evidence_level",
        "confidence_level",
        "ethical_risk_level",
        "sensitivity_level",
    }
    merged = admin_market_wisdom_entry(entry)
    for field in editable_fields:
        if field in payload:
            merged[field] = payload.get(field)
    for field in ("behaviour_tags", "context_tags", "audience_tags", "related_gsn_modules"):
        if field in payload:
            merged[field] = payload.get(field)

    validation = validate_market_wisdom_payload(db, merged, exclude_public_id=public_id)
    if not validation.get("ok"):
        raise ValueError(_safe_str(validation.get("reason")) or "Wisdom entry failed validation.")

    for field in editable_fields:
        if field in payload:
            setattr(entry, field, _safe_str(payload.get(field)) or None)
    if "decision_choices" in payload:
        entry.decision_choices_json = _json_choices(payload.get("decision_choices"))
    for field, column in (
        ("behaviour_tags", "behaviour_tags_json"),
        ("context_tags", "context_tags_json"),
        ("audience_tags", "audience_tags_json"),
        ("related_gsn_modules", "related_gsn_modules_json"),
    ):
        if field in payload:
            setattr(entry, column, _json_list(payload.get(field)))

    if "status" in payload:
        status = _safe_str(payload.get("status"))
        if status not in MARKET_WISDOM_STATUSES:
            raise ValueError("Invalid Market Wisdom status.")
        entry.status = status
        entry.reviewed_at = _now()
        entry.reviewed_by = getattr(actor, "id", None)
        if status == "approved":
            entry.approved_at = _now()
        if status in {"rejected", "retired"}:
            entry.approved_at = None

    entry.originality_hash = _safe_str(validation.get("originality_hash"))
    entry.semantic_fingerprint = _safe_str(validation.get("semantic_fingerprint"))
    entry.validation_json = json.dumps(validation, ensure_ascii=True, sort_keys=True)
    entry.version = int(entry.version or 1) + 1
    entry.updated_at = _now()
    db.add(entry)
    db.commit()
    db.refresh(entry)
    return entry


def _resolve_market_wisdom_community_scope(
    db: Session,
    *,
    user: Optional[User],
    requested_clan_id: Optional[int],
) -> Optional[int]:
    user_id = int(getattr(user, "id", 0) or 0)
    if not user_id:
        if requested_clan_id is not None:
            raise LookupError("Community not found.")
        return None

    resolved_clan_id = int(requested_clan_id) if requested_clan_id is not None else None
    if resolved_clan_id is None:
        owned_shop = (
            db.query(MarketplaceShop)
            .filter(MarketplaceShop.owner_user_id == user_id)
            .order_by(MarketplaceShop.id.asc())
            .first()
        )
        if owned_shop is not None and owned_shop.clan_id is not None:
            resolved_clan_id = int(owned_shop.clan_id)

    if resolved_clan_id is None:
        return None

    clan_exists = db.get(Clan, resolved_clan_id) is not None
    membership_exists = (
        db.query(ClanMembership.id)
        .filter(
            ClanMembership.clan_id == resolved_clan_id,
            ClanMembership.user_id == user_id,
            ClanMembership.left_at.is_(None),
        )
        .first()
        is not None
    )
    if not clan_exists or not membership_exists:
        raise LookupError("Community not found.")
    return resolved_clan_id


def _market_wisdom_feedback_context_key(
    *,
    clan_id: Optional[int],
    signal_terms: Iterable[str],
) -> str:
    context = "|".join(
        [
            f"clan:{int(clan_id) if clan_id is not None else 'general'}",
            *sorted({_normalise_text(term) for term in signal_terms if _safe_str(term)}),
        ]
    )
    digest = hashlib.sha256(context.encode("utf-8")).hexdigest()[:20]
    return f"mentorship-context:{digest}"


def _market_wisdom_exposure_signal(
    *,
    content_version: int,
    context_key: Optional[str] = None,
    outcome_signal: Optional[str] = None,
) -> str:
    parts = [f"{MARKET_WISDOM_EXPOSURE_VERSION_PREFIX}{int(content_version)}"]
    clean_context = _safe_str(context_key)
    clean_signal = _safe_str(outcome_signal)
    if clean_context:
        parts.append(f"ctx:{clean_context}")
    if clean_signal and clean_signal != clean_context:
        parts.append(f"sig:{clean_signal}")
    return "|".join(parts)[:160]


def _market_wisdom_exposure_signal_parts(value: Optional[str]) -> Dict[str, Any]:
    result: Dict[str, Any] = {
        "content_version": None,
        "context_key": "",
        "outcome_signal": "",
    }
    for part in _safe_str(value).split("|"):
        if part.startswith(MARKET_WISDOM_EXPOSURE_VERSION_PREFIX):
            try:
                result["content_version"] = int(
                    part[len(MARKET_WISDOM_EXPOSURE_VERSION_PREFIX) :]
                )
            except (TypeError, ValueError):
                result["content_version"] = None
        elif part.startswith("ctx:"):
            result["context_key"] = part[4:]
        elif part.startswith("sig:"):
            result["outcome_signal"] = part[4:]
    return result


def _market_wisdom_feedback_preferences(
    db: Session,
    *,
    user: Optional[User],
    context_key: str,
) -> Dict[str, set[int]]:
    user_id = int(getattr(user, "id", 0) or 0)
    preferences = {
        "helpful": set(),
        "suppressed": set(),
    }
    if not user_id:
        return preferences

    feedback_since = _now() - timedelta(days=MARKET_WISDOM_FEEDBACK_SUPPRESSION_DAYS)
    rows = (
        db.query(MarketWisdomExposure)
        .filter(MarketWisdomExposure.user_id == user_id)
        .filter(MarketWisdomExposure.feedback.isnot(None))
        .filter(MarketWisdomExposure.created_at >= feedback_since)
        .order_by(MarketWisdomExposure.created_at.desc(), MarketWisdomExposure.id.desc())
        .all()
    )
    seen_entry_ids: set[int] = set()
    for row in rows:
        entry_id = int(row.wisdom_entry_id)
        if entry_id in seen_entry_ids:
            continue
        seen_entry_ids.add(entry_id)
        feedback = _safe_str(row.feedback)
        if feedback == "helpful":
            preferences["helpful"].add(entry_id)
        elif feedback in {"already_doing", "not_relevant", "not_helpful"}:
            preferences["suppressed"].add(entry_id)
        elif feedback == "wrong_context" and _safe_str(
            _market_wisdom_exposure_signal_parts(row.outcome_signal).get("context_key")
        ) == context_key:
            preferences["suppressed"].add(entry_id)
    return preferences


def _legacy_think_apply(entry: MarketWisdomEntry) -> Dict[str, Any]:
    challenge = LEGACY_THINK_APPLY_ENTRY_CHALLENGES.get(entry.public_id)
    if challenge is None and entry.public_id.startswith("MW-PILOT-"):
        move_code = entry.public_id.rsplit("-", 1)[-1]
        challenge = LEGACY_THINK_APPLY_MOVE_CHALLENGES.get(move_code)
    if challenge is None:
        category = _normalise_text(entry.category)
        challenge = LEGACY_THINK_APPLY_CATEGORY_CHALLENGES.get(category)
    if challenge is None:
        challenge = {
            "scenario": (
                "You must make a real decision today. The facts are incomplete, and two sensible people could choose differently."
            ),
            "question": (
                "How would you use today's lesson to identify the real problem, compare another possible explanation, choose a practical first step, and explain why your choice fits the situation?"
            ),
        }

    return {
        "label": "Think & Apply",
        "title": "Today's real-life challenge",
        "scenario_label": "Real-life situation",
        "scenario": challenge["scenario"],
        "mentor_explanation": _safe_str(challenge.get("mentor_explanation")),
        "question": challenge["question"],
        "evaluation_dimensions": [
            "Name the problem",
            "Use today's lesson",
            "Choose one first step",
            "Explain why it helps",
        ],
        "evaluation_available": False,
        "evaluation_boundary": (
            "Your answer stays on this screen. GSN does not send, save, or grade it. "
            "You can copy or share it only when you choose to."
        ),
    }

def _build_market_wisdom_mentorship_context(
    entry: MarketWisdomEntry,
    *,
    commerce_signal: Dict[str, Any],
    context_key: str,
) -> Dict[str, Any]:
    commerce_state = _safe_str(commerce_signal.get("state"))
    commerce_is_usable = (
        bool(commerce_signal.get("available")) and commerce_state != "shop_paused"
    )
    observation = (
        _safe_str(commerce_signal.get("headline"))
        if commerce_is_usable
        else (
            "This lesson is here to help you think. It does not say that "
            "you or your Shop did anything wrong."
        )
    )
    lesson = _safe_str(entry.short_message) or _safe_str(entry.principle)
    action_text = (
        _safe_str(entry.action_prompt)
        or "Choose one small next step only if it fits your situation."
    )
    question = "What is one small thing you could do differently after this lesson?"
    related_modules = {
        _normalise_text(item)
        for item in _read_json_list(entry.related_gsn_modules_json)
        if _safe_str(item)
    }
    goal_supported = "focus commitments" in related_modules

    return {
        "public_id": entry.public_id,
        "content_version": int(entry.version or 1),
        "observation": observation,
        "observation_basis": (
            "authorised_commerce" if commerce_is_usable else "reviewed_general"
        ),
        "lesson": lesson,
        "reflection_question": question,
        "action": {
            "text": action_text,
            "reason": _market_wisdom_action_reason(entry),
            "label": (
                _safe_str(commerce_signal.get("first_action_label"))
                if commerce_is_usable
                else ""
            ),
            "route": (
                _safe_str(commerce_signal.get("first_action_route"))
                if commerce_is_usable
                else ""
            ),
            "optional": True,
        },
        "goal_choice": {
            "supported": goal_supported,
            "label": "Use Focus Commitments" if goal_supported else "",
            "route": (
                "/app/dashboard#focus-commitments" if goal_supported else ""
            ),
            "reflection_only": not goal_supported,
        },
        "think_apply": _legacy_think_apply(entry),
        "presentation_mapping": {
            "market": "observation",
            "guide": "lesson_and_reflection_question",
            "now": "action",
        },
        "feedback": {
            "context_key": context_key,
            "requires_exposure_id": True,
            "requires_content_version": True,
            "reversible": True,
            "options": [
                {"value": value, **details}
                for value, details in MARKET_WISDOM_FEEDBACK_OPTIONS.items()
            ],
            "boundary": (
                "Feedback changes future guidance selection only. It never changes "
                "access, visibility, trust, credit, or standing. You can replace "
                "your choice on this same reading."
            ),
        },
    }


def recommend_market_wisdom(
    db: Session,
    *,
    user: Optional[User] = None,
    clan_id: Optional[int] = None,
    context: Optional[str] = None,
    signals: Optional[Iterable[str]] = None,
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_market_wisdom_community_scope(
        db,
        user=user,
        requested_clan_id=clan_id,
    )
    ensure_seed_market_wisdom(db)
    commerce_signal = build_market_wisdom_commerce_signal(
        db,
        viewer=user,
        clan_id=resolved_clan_id,
    )
    signal_terms = {_normalise_text(context)}
    for signal in signals or []:
        if _safe_str(signal):
            signal_terms.add(_normalise_text(signal))
    if (
        commerce_signal.get("available")
        and _safe_str(commerce_signal.get("state")) != "shop_paused"
    ):
        for signal in commerce_signal.get("ranking_signals") or []:
            if _safe_str(signal):
                signal_terms.add(_normalise_text(signal))
    signal_terms = {term for term in signal_terms if term}
    feedback_context_key = _market_wisdom_feedback_context_key(
        clan_id=resolved_clan_id,
        signal_terms=signal_terms,
    )
    feedback_preferences = _market_wisdom_feedback_preferences(
        db,
        user=user,
        context_key=feedback_context_key,
    )

    cooldown_since = _now() - timedelta(days=7)
    exposed_ids: set[int] = set()
    if user is not None:
        rows = (
            db.query(MarketWisdomExposure.wisdom_entry_id)
            .filter(MarketWisdomExposure.user_id == getattr(user, "id", None))
            .filter(MarketWisdomExposure.shown_at >= cooldown_since)
            .all()
        )
        exposed_ids.update(int(row[0]) for row in rows if row[0])
    if resolved_clan_id:
        rows = (
            db.query(MarketWisdomExposure.wisdom_entry_id)
            .filter(MarketWisdomExposure.clan_id == int(resolved_clan_id))
            .filter(MarketWisdomExposure.shown_at >= cooldown_since)
            .all()
        )
        exposed_ids.update(int(row[0]) for row in rows if row[0])

    entries = (
        db.query(MarketWisdomEntry)
        .filter(MarketWisdomEntry.status == "approved")
        .filter(MarketWisdomEntry.language == "en")
        .all()
    )
    if not entries:
        return {
            "ok": True,
            "recommendation": get_daily_market_wisdom(db),
            "commerce_signal": commerce_signal,
        }

    marketplace_request = any(
        term in {"marketplace", "market", "shop", "trade", "merchant", "demand", "spotlight"}
        for term in signal_terms
    )

    def score(entry: MarketWisdomEntry) -> int:
        value = 0
        behaviour_tags = _read_json_list(entry.behaviour_tags_json)
        context_tags = _read_json_list(entry.context_tags_json)
        related_modules = _read_json_list(entry.related_gsn_modules_json)
        exact_tags = {
            _normalise_text(item)
            for item in [*behaviour_tags, *context_tags, *related_modules]
            if _safe_str(item)
        }
        searchable = " ".join(
            [
                _safe_str(entry.category),
                _safe_str(entry.subcategory),
                " ".join(behaviour_tags),
                " ".join(context_tags),
                " ".join(related_modules),
                _safe_str(entry.title),
                _safe_str(entry.principle),
                _safe_str(entry.short_message),
                _safe_str(entry.explanation),
                _safe_str(entry.business_application),
                _safe_str(entry.community_application),
                _safe_str(entry.leadership_application),
                _safe_str(entry.action_prompt),
                _safe_str(entry.when_to_apply),
            ]
        ).lower()
        for term in signal_terms:
            for token in term.split():
                if len(token) > 2 and token in searchable:
                    value += 4
                if len(token) > 2 and token in exact_tags:
                    value += 10
        if marketplace_request:
            marketplace_markers = {
                "marketplace",
                "shop",
                "trade",
                "merchant",
                "buyer",
                "seller",
                "customer",
                "delivery",
                "demand",
                "spotlight",
                "marketing",
                "repost",
            }
            marketplace_overlap = {
                tag
                for tag in exact_tags
                for marker in marketplace_markers
                if marker in tag
            }
            category_text = _normalise_text(
                f"{entry.category} {entry.subcategory} {entry.title}"
            )
            if marketplace_overlap:
                value += 8 + (4 * min(len(marketplace_overlap), 4))
            if any(marker in category_text for marker in marketplace_markers):
                value += 8
        if entry.id in exposed_ids:
            value -= 20
        if entry.id in feedback_preferences["helpful"]:
            value += 6
        if _safe_str(entry.ethical_risk_level) == "low":
            value += 2
        return value

    unsuppressed_entries = [
        entry for entry in entries if entry.id not in feedback_preferences["suppressed"]
    ]
    candidate_entries = unsuppressed_entries or entries
    ranked = sorted(
        candidate_entries, key=lambda item: (score(item), item.public_id), reverse=True
    )
    reviewed_context_candidates: List[MarketWisdomEntry] = []
    if _reviewed_context_wisdom_is_due():
        if signal_terms:
            best_score = score(ranked[0])
            reviewed_context_candidates = [
                entry
                for entry in candidate_entries
                if entry.public_id in REVIEWED_CONTEXT_WISDOM_PUBLIC_IDS
                and score(entry) >= best_score - 4
            ]
        else:
            reviewed_context_candidates = candidate_entries
    regional_selection = _select_reviewed_context_wisdom_entry(
        reviewed_context_candidates
    )
    selected = regional_selection or ranked[0]
    why = "Selected from approved Market Wisdom entries."
    signal_basis = "server_commerce" if commerce_signal.get("available") else (
        "inferred" if signal_terms else "general"
    )
    if regional_selection is not None:
        why = "Today's reading brings a reviewed regional, economic, or practical lesson into GSN."
    elif signal_terms:
        why = "Selected because the current context overlaps with approved behaviour and module tags."
    if selected.id in exposed_ids:
        why = "Selected as fallback after recent exposure cooldown reduced closer matches."
    if feedback_preferences["suppressed"]:
        why = "Selected as a reviewed fallback after your recent guidance feedback."

    mentorship_context = _build_market_wisdom_mentorship_context(
        selected,
        commerce_signal=commerce_signal,
        context_key=feedback_context_key,
    )

    return {
        "ok": True,
        "recommendation": public_market_wisdom_entry(selected, why_selected=why),
        "why_selected": why,
        "trigger_signal": sorted(signal_terms)[0] if signal_terms else "daily-general",
        "signal_basis": signal_basis,
        "confidence_level": selected.confidence_level,
        "recommended_next_action": selected.action_prompt,
        "recommended_next_action_reason": _market_wisdom_action_reason(selected),
        "commerce_signal": commerce_signal,
        "mentorship_context": mentorship_context,
        "policy": {
            "describes_behaviour_not_character": True,
            "no_social_scoring": True,
            "no_public_behavioural_surveillance": True,
            "cooldown_days": 7,
        },
    }


def record_market_wisdom_feedback(
    db: Session,
    *,
    exposure_id: int,
    public_id: str,
    user: Optional[User] = None,
    clan_id: Optional[int] = None,
    feedback: str,
    outcome_signal: Optional[str] = None,
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_market_wisdom_community_scope(
        db,
        user=user,
        requested_clan_id=clan_id,
    )
    feedback_key = _safe_str(feedback)
    if feedback_key not in MARKET_WISDOM_FEEDBACK_OPTIONS:
        raise ValueError("Invalid Market Wisdom feedback option.")

    entry = (
        db.query(MarketWisdomEntry)
        .filter(MarketWisdomEntry.public_id == public_id)
        .first()
    )
    if not entry:
        raise LookupError("Market Wisdom entry not found.")

    user_id = int(getattr(user, "id", 0) or 0)
    exposure = (
        db.query(MarketWisdomExposure)
        .filter(MarketWisdomExposure.id == int(exposure_id))
        .filter(MarketWisdomExposure.wisdom_entry_id == int(entry.id))
        .filter(MarketWisdomExposure.user_id == user_id)
        .first()
    )
    if exposure is None or (
        exposure.clan_id is None and resolved_clan_id is not None
    ) or (
        exposure.clan_id is not None
        and int(exposure.clan_id) != int(resolved_clan_id or 0)
    ):
        raise LookupError("Market Wisdom exposure not found.")

    exposure_signal = _market_wisdom_exposure_signal_parts(exposure.outcome_signal)
    if exposure_signal.get("content_version") != int(entry.version or 1):
        raise ValueError(
            "This Market Wisdom reading changed after it was shown. Open the current reading before leaving feedback."
        )

    exposure.feedback = feedback_key
    exposure.outcome_signal = _market_wisdom_exposure_signal(
        content_version=int(entry.version or 1),
        context_key=_safe_str(outcome_signal),
        outcome_signal=_safe_str(exposure_signal.get("outcome_signal")),
    )
    if exposure.opened_at is None:
        exposure.opened_at = _now()
    db.add(exposure)
    db.commit()
    db.refresh(exposure)
    option = MARKET_WISDOM_FEEDBACK_OPTIONS[feedback_key]
    return {
        "ok": True,
        "exposure_id": exposure.id,
        "public_id": entry.public_id,
        "action": "opened",
        "feedback": exposure.feedback,
        "outcome_signal": exposure.outcome_signal,
        "effect": option["effect"],
        "suppression_scope": option["suppression_scope"],
    }


def record_market_wisdom_exposure(
    db: Session,
    *,
    public_id: str,
    action: str = "shown",
    user: Optional[User] = None,
    clan_id: Optional[int] = None,
    feedback: Optional[str] = None,
    outcome_signal: Optional[str] = None,
) -> Dict[str, Any]:
    resolved_clan_id = _resolve_market_wisdom_community_scope(
        db,
        user=user,
        requested_clan_id=clan_id,
    )
    ensure_seed_market_wisdom(db)
    entry = db.query(MarketWisdomEntry).filter(MarketWisdomEntry.public_id == public_id).first()
    if not entry:
        raise LookupError("Market Wisdom entry not found.")

    action_key = _safe_str(action) or "shown"
    timestamp_field = MARKET_WISDOM_EXPOSURE_ACTIONS.get(action_key)
    if not timestamp_field:
        raise ValueError("Invalid Market Wisdom exposure action.")

    exposure = MarketWisdomExposure(
        wisdom_entry_id=entry.id,
        user_id=getattr(user, "id", None),
        clan_id=resolved_clan_id,
        feedback=_safe_str(feedback) or None,
        outcome_signal=_market_wisdom_exposure_signal(
            content_version=int(entry.version or 1),
            outcome_signal=outcome_signal,
        ),
    )
    setattr(exposure, timestamp_field, _now())
    db.add(exposure)
    db.commit()
    db.refresh(exposure)
    return {
        "ok": True,
        "exposure_id": exposure.id,
        "public_id": entry.public_id,
        "action": action_key,
        "feedback": exposure.feedback,
        "outcome_signal": exposure.outcome_signal,
    }
