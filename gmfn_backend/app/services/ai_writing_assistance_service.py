from __future__ import annotations

import hashlib
import os
import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Optional, Protocol

import httpx

from sqlalchemy import text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.models import AIAssistanceAllowance, AIAssistanceAttempt


SHOP_UPDATE_FEATURE = 'shop_update_writing'
PRODUCT_DESCRIPTION_FEATURE = 'product_description_writing'
SPOTLIGHT_TRANSCRIPTION_FEATURE = 'spotlight_voice_transcription'
PERSONAL_ASSISTANT_TRANSCRIPTION_FEATURE = 'personal_assistant_voice_transcription'
SHOP_ANALYTICS_GUIDANCE_FEATURE = 'shop_analytics_guidance'
SPOTLIGHT_VALUE_COACHING_FEATURE = 'spotlight_value_coaching'
SHARED_ALLOWANCE_LEDGER_FEATURE = SHOP_UPDATE_FEATURE


FAKE_PROVIDER_KEY = 'fake'
OPENAI_PROVIDER_KEY = 'openai_responses'
OPENAI_TRANSCRIPTION_PROVIDER_KEY = 'openai_transcriptions'
RETRYABLE_PROVIDER_STATUSES = {429, 500, 502, 503, 504}
SHOP_UPDATE_REWRITE_INSTRUCTION = (
    'Rewrite this Shop Update clearly and briefly. Preserve every price, quantity, date, '
    'availability condition, delivery or collection condition, uncertainty, and customer '
    'instruction. Do not invent stock, discounts, guarantees, payment, delivery, or other facts. '
    'Return only the suggested Shop Update text.'
)
PRODUCT_DESCRIPTION_REWRITE_INSTRUCTION = (
    'Rewrite this product or service description clearly and briefly. Preserve every price, '
    'quantity, date, availability condition, delivery or collection condition, uncertainty, '
    'specification and customer instruction. Do not invent stock, discounts, guarantees, '
    'payment, delivery, specifications or other facts. Return only the suggested description.'
)
SHOP_ANALYTICS_GUIDANCE_INSTRUCTION = (
    'Explain the supplied GSN Shop analytics guidance in plain, practical language. '
    'Preserve every number, uncertainty, possible explanation, review point, and next action. '
    'Do not claim a cause, sale, customer intention, availability, payment, or outcome that the '
    'supplied guidance does not establish. Return only the explanation.'
)
SPOTLIGHT_VALUE_COACHING_INSTRUCTION = (
    'Suggest one short Spotlight advert description using only the supplied product facts, '
    'current seller message, selected media type and reviewed wording. Keep it to two short '
    'sentences. Preserve every price, quantity, condition, uncertainty and customer instruction. '
    'Do not claim that you inspected the media. Do not invent performance, availability, stock, '
    'discounts, guarantees, payment, delivery, customer results or sales. Return only the wording.'
)


@dataclass(frozen=True)
class WritingProviderOutcome:
    status: str
    suggestion: Optional[str] = None
    rejection_code: Optional[str] = None
    provider_request_id: Optional[str] = None
    retryable: bool = False


class WritingAssistanceProvider(Protocol):
    key: str

    def generate(self, original: str, *, request_id: str) -> WritingProviderOutcome:
        ...


@dataclass(frozen=True)
class TranscriptionProviderOutcome:
    status: str
    transcript: Optional[str] = None
    rejection_code: Optional[str] = None
    provider_request_id: Optional[str] = None
    retryable: bool = False


class TranscriptionAssistanceProvider(Protocol):
    key: str

    def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str,
        mime_type: str,
        request_id: str,
    ) -> TranscriptionProviderOutcome:
        ...


class AIAssistanceError(Exception):
    def __init__(self, code: str, message: str, *, status_code: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _normalise_ogg_opus_upload(
    audio_bytes: bytes,
    *,
    filename: str,
    mime_type: str,
) -> tuple[str, str]:
    resolved_filename = str(filename or 'spotlight-answer.webm').strip()[:180]
    resolved_mime = str(mime_type or '').strip().lower().split(';', 1)[0]
    if bytes(audio_bytes or b'').startswith(b'OggS') and (
        resolved_mime in {'audio/opus', 'audio/x-opus'}
        or resolved_filename.lower().endswith('.opus')
    ):
        resolved_mime = 'audio/ogg'
        if resolved_filename.lower().endswith('.opus'):
            resolved_filename = f'{resolved_filename[:-5]}.ogg'
    return resolved_filename, resolved_mime


def _provider_http_rejection_code(response: httpx.Response) -> str:
    status_code = int(response.status_code)
    if status_code != 429:
        return f'provider_http_{status_code}'
    try:
        payload = response.json()
    except ValueError:
        payload = {}
    error = payload.get('error') if isinstance(payload, dict) else None
    provider_code = str(error.get('code') or '').strip().lower() if isinstance(error, dict) else ''
    provider_type = str(error.get('type') or '').strip().lower() if isinstance(error, dict) else ''
    if 'insufficient_quota' in {provider_code, provider_type}:
        return 'provider_insufficient_quota'
    return 'provider_rate_limit'


def _as_utc(value: Optional[datetime]) -> Optional[datetime]:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _flag(name: str, default: bool = False) -> bool:
    value = str(os.getenv(name, "1" if default else "0") or "").strip().lower()
    return value in {"1", "true", "yes", "on"}


def _limit(name: str, default: int) -> int:
    try:
        return max(1, int(os.getenv(name, str(default))))
    except (TypeError, ValueError):
        return default


def writing_assistance_enabled() -> bool:
    dev_mode = _flag("GMFN_DEV_MODE")
    return _flag("GMFN_AI_ASSISTANCE_ENABLED", dev_mode) and _flag(
        "GMFN_AI_SHOP_UPDATE_ENABLED", dev_mode
    )


def product_description_assistance_enabled() -> bool:
    dev_mode = _flag("GMFN_DEV_MODE")
    return _flag("GMFN_AI_ASSISTANCE_ENABLED", dev_mode) and _flag(
        "GMFN_AI_PRODUCT_DESCRIPTION_ENABLED", dev_mode
    )


def guidance_assistance_enabled() -> bool:
    dev_mode = _flag('GMFN_DEV_MODE')
    return _flag('GMFN_AI_ASSISTANCE_ENABLED', dev_mode) and _flag(
        'GMFN_AI_GUIDANCE_ENABLED', dev_mode
    )


def spotlight_coaching_assistance_enabled() -> bool:
    dev_mode = _flag('GMFN_DEV_MODE')
    return _flag('GMFN_AI_ASSISTANCE_ENABLED', dev_mode) and _flag(
        'GMFN_AI_SPOTLIGHT_COACHING_ENABLED', dev_mode
    )


def transcription_assistance_enabled() -> bool:
    dev_mode = _flag('GMFN_DEV_MODE')
    return _flag('GMFN_AI_ASSISTANCE_ENABLED', dev_mode) and _flag(
        'GMFN_AI_TRANSCRIPTION_ENABLED', dev_mode
    )


def source_fingerprint(value: str) -> str:
    normalised = " ".join(str(value or "").strip().split())
    return hashlib.sha256(normalised.encode("utf-8")).hexdigest()


def source_fingerprint_bytes(value: bytes, *, context: str = '') -> str:
    digest = hashlib.sha256()
    digest.update(bytes(value or b''))
    digest.update(str(context or '').encode('utf-8'))
    return digest.hexdigest()


def _cleanup_private_content(db: Session, *, now: datetime) -> None:
    rows = (
        db.query(AIAssistanceAttempt)
        .filter(AIAssistanceAttempt.content_purge_after.isnot(None))
        .filter(AIAssistanceAttempt.content_purge_after <= now)
        .filter(
            (AIAssistanceAttempt.original_text.isnot(None))
            | (AIAssistanceAttempt.suggestion_text.isnot(None))
        )
        .limit(100)
        .all()
    )
    for row in rows:
        row.original_text = None
        row.suggestion_text = None
        db.add(row)


def _attempt_payload(row: AIAssistanceAttempt, *, duplicate: bool = False) -> dict[str, Any]:
    now = _now()
    status = row.status
    result_expires_at = _as_utc(row.result_expires_at)
    if status == "succeeded" and result_expires_at and result_expires_at <= now:
        status = "expired"
    return {
        "attempt_id": int(row.id),
        "client_request_id": row.client_request_id,
        "source_fingerprint": row.source_fingerprint,
        "status": status,
        "original_text": row.original_text,
        "suggestion_text": row.suggestion_text if status == "succeeded" else None,
        "rejection_code": row.rejection_code,
        "provider": row.provider_key,
        "provider_attempt_count": int(row.provider_attempt_count or 0),
        "logical_attempt_count": 1,
        "provider_submissions": int(row.provider_attempt_count or 0),
        "simulated": row.provider_key == FAKE_PROVIDER_KEY,
        "duplicate": duplicate,
        "publishes_automatically": False,
        "member_charge": None,
        "expires_at": result_expires_at.isoformat() if result_expires_at else None,
    }


def _ensure_allowance_row(
    db: Session,
    *,
    scope_type: str,
    scope_id: int,
    period_key: str,
    limit_count: int,
) -> None:
    db.execute(
        text(
            """
            INSERT INTO ai_assistance_allowances (
                feature_key, scope_type, scope_id, period_key, used_count, limit_count,
                created_at, updated_at
            ) VALUES (
                :feature_key, :scope_type, :scope_id, :period_key, 0, :limit_count,
                CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
            )
            ON CONFLICT(feature_key, scope_type, scope_id, period_key) DO NOTHING
            """
        ),
        {
            "feature_key": SHARED_ALLOWANCE_LEDGER_FEATURE,
            "scope_type": scope_type,
            "scope_id": scope_id,
            "period_key": period_key,
            "limit_count": limit_count,
        },
    )


def reserve_ai_provider_submission(db: Session, *, user_id: int, now: datetime) -> None:
    daily_period = now.strftime('%Y-%m-%d')
    pilot_period = str(os.getenv('GMFN_AI_PILOT_PERIOD_KEY', 'pilot-v1') or '').strip()
    if not pilot_period or len(pilot_period) > 24:
        raise AIAssistanceError(
            'invalid_pilot_period',
            'Platform-funded assistance is temporarily unavailable. Your work is unchanged.',
            status_code=503,
        )
    scopes = (
        ('member', int(user_id), daily_period, _limit('GMFN_AI_MEMBER_DAILY_LIMIT', 3)),
        ('global', 0, daily_period, _limit('GMFN_AI_GLOBAL_DAILY_LIMIT', 100)),
        ('pilot', 0, pilot_period, _limit('GMFN_AI_TOTAL_PILOT_LIMIT', 1000)),
    )
    for scope_type, scope_id, period_key, limit_count in scopes:
        _ensure_allowance_row(
            db,
            scope_type=scope_type,
            scope_id=scope_id,
            period_key=period_key,
            limit_count=limit_count,
        )
        result = db.execute(
            update(AIAssistanceAllowance)
            .where(AIAssistanceAllowance.feature_key == SHARED_ALLOWANCE_LEDGER_FEATURE)
            .where(AIAssistanceAllowance.scope_type == scope_type)
            .where(AIAssistanceAllowance.scope_id == scope_id)
            .where(AIAssistanceAllowance.period_key == period_key)
            .where(AIAssistanceAllowance.used_count < limit_count)
            .values(
                used_count=AIAssistanceAllowance.used_count + 1,
                limit_count=limit_count,
                updated_at=now,
            )
        )
        if int(result.rowcount or 0) != 1:
            raise AIAssistanceError(
                'allowance_exhausted',
                'The shared platform-funded assistance allowance is finished. Your work is unchanged.',
                status_code=429,
            )


def writing_fidelity_issues(original: str, suggestion: str) -> list[str]:
    source = " ".join(str(original or "").lower().split())
    candidate = " ".join(str(suggestion or "").lower().split())
    issues: list[str] = []
    for fact in set(re.findall(r"(?:[£$€₦]\s?\d[\d,.]*|\d[\d,.]*|monday|tuesday|wednesday|thursday|friday|saturday|sunday)", source)):
        if fact not in candidate:
            issues.append(f"missing_fact:{fact}")
    required_concepts = {
        "pickup": ("pickup", "pick up"),
        "collection": ("collection", "collect"),
        "delivery": ("delivery", "deliver"),
        "ask": ("ask", "confirm", "check"),
        "not": (" not ", "no ", "unavailable"),
        "extra_cost": ("costs extra", "extra cost", "extra charge", "charged separately"),
    }
    padded_source = f" {source} "
    padded_candidate = f" {candidate} "
    for key, markers in required_concepts.items():
        if any(marker in padded_source for marker in markers) and not any(
            marker in padded_candidate for marker in markers
        ):
            issues.append(f"missing_condition:{key}")
    invented_claims = (
        "free delivery",
        "guaranteed",
        "always available",
        "all sizes available",
        "in stock now",
        "kills germs",
        "germ-killing",
        "antibacterial",
        "removes all stains",
        "works instantly",
        "lasts all day",
        "clinically proven",
    )
    for claim in invented_claims:
        if claim in candidate and claim not in source:
            issues.append(f"invented_claim:{claim}")
    return sorted(set(issues))


def spotlight_coaching_fidelity_issues(context: str, suggestion: str) -> list[str]:
    preserved_lines = []
    for line in str(context or '').splitlines():
        if line.startswith('Current seller message:') or line.startswith(
            'Reviewed short wording:'
        ):
            preserved_lines.append(line.split(':', 1)[1].strip())
    source = ' '.join(value for value in preserved_lines if value and value != 'none supplied')
    return writing_fidelity_issues(source, suggestion)


class FakeWritingAssistanceProvider:
    key = FAKE_PROVIDER_KEY

    def generate(self, original: str, *, request_id: str) -> WritingProviderOutcome:
        status, suggestion, rejection_code = _fake_provider(original, request_id=request_id)
        return WritingProviderOutcome(
            status=status,
            suggestion=suggestion,
            rejection_code=rejection_code,
            provider_request_id=f'fake-{request_id}',
        )


class OpenAIResponsesWritingProvider:
    key = OPENAI_PROVIDER_KEY

    def __init__(
        self,
        *,
        http_client: Optional[httpx.Client] = None,
        instruction: str = SHOP_UPDATE_REWRITE_INSTRUCTION,
    ):
        self._http_client = http_client
        self._instruction = str(instruction or SHOP_UPDATE_REWRITE_INSTRUCTION).strip()
        self._base_url = str(
            os.getenv('GMFN_AI_OPENAI_BASE_URL', 'https://api.openai.com/v1') or ''
        ).rstrip('/')
        self._api_key = str(os.getenv('GMFN_AI_OPENAI_API_KEY', '') or '').strip()
        self._model = str(os.getenv('GMFN_AI_OPENAI_MODEL', 'gpt-6.2-sol') or '').strip()
        self._max_input_tokens = _limit('GMFN_AI_MAX_INPUT_TOKENS', 2000)
        self._max_output_tokens = _limit('GMFN_AI_MAX_OUTPUT_TOKENS', 600)
        self._timeout_seconds = float(_limit('GMFN_AI_PROVIDER_TIMEOUT_SECONDS', 15))

    def _extract_suggestion(self, payload: Any) -> Optional[str]:
        if not isinstance(payload, dict):
            return None
        direct = str(payload.get('output_text') or '').strip()
        if direct:
            return direct
        for output_item in payload.get('output') or []:
            if not isinstance(output_item, dict):
                continue
            for content_item in output_item.get('content') or []:
                if not isinstance(content_item, dict):
                    continue
                if content_item.get('type') != 'output_text':
                    continue
                candidate = str(content_item.get('text') or '').strip()
                if candidate:
                    return candidate
        return None

    def generate(self, original: str, *, request_id: str) -> WritingProviderOutcome:
        input_bytes = len(
            f'{self._instruction}\n{original}'.encode('utf-8')
        )
        if input_bytes > self._max_input_tokens:
            return WritingProviderOutcome(
                status='failed',
                rejection_code='provider_input_ceiling_exceeded',
            )
        request_body = {
            'model': self._model,
            'store': False,
            'max_output_tokens': self._max_output_tokens,
            'input': [
                {
                    'role': 'developer',
                    'content': [
                        {'type': 'input_text', 'text': self._instruction}
                    ],
                },
                {
                    'role': 'user',
                    'content': [{'type': 'input_text', 'text': original}],
                },
            ],
        }
        headers = {
            'Authorization': f'Bearer {self._api_key}',
            'Content-Type': 'application/json',
            'X-Client-Request-Id': request_id,
        }
        owns_client = self._http_client is None
        client = self._http_client or httpx.Client(timeout=self._timeout_seconds)
        try:
            response = client.post(
                f'{self._base_url}/responses',
                headers=headers,
                json=request_body,
                timeout=self._timeout_seconds,
            )
        except (httpx.TimeoutException, httpx.TransportError):
            return WritingProviderOutcome(
                status='unknown',
                rejection_code='provider_outcome_unknown',
            )
        finally:
            if owns_client:
                client.close()
        provider_request_id = str(response.headers.get('x-request-id') or '').strip() or None
        if response.status_code in RETRYABLE_PROVIDER_STATUSES:
            return WritingProviderOutcome(
                status='failed',
                rejection_code=f'provider_http_{response.status_code}',
                provider_request_id=provider_request_id,
                retryable=True,
            )
        if response.status_code < 200 or response.status_code >= 300:
            return WritingProviderOutcome(
                status='failed',
                rejection_code=f'provider_http_{response.status_code}',
                provider_request_id=provider_request_id,
            )
        try:
            response_payload = response.json()
        except ValueError:
            return WritingProviderOutcome(
                status='unknown',
                rejection_code='provider_response_unreadable',
                provider_request_id=provider_request_id,
            )
        provider_request_id = (
            provider_request_id
            or str(response_payload.get('id') or '').strip()
            or None
        )
        suggestion = self._extract_suggestion(response_payload)
        if not suggestion:
            return WritingProviderOutcome(
                status='unknown',
                rejection_code='provider_response_missing_text',
                provider_request_id=provider_request_id,
            )
        return WritingProviderOutcome(
            status='succeeded',
            suggestion=suggestion,
            provider_request_id=provider_request_id,
        )


class FakeGuidanceAssistanceProvider:
    key = FAKE_PROVIDER_KEY

    def generate(self, original: str, *, request_id: str) -> WritingProviderOutcome:
        if '[FAKE:UNKNOWN]' in original:
            return WritingProviderOutcome(
                status='unknown',
                rejection_code='provider_outcome_unknown',
                provider_request_id=f'fake-{request_id}',
            )
        cleaned = original.replace('[FAKE:UNKNOWN]', '').strip()
        return WritingProviderOutcome(
            status='succeeded',
            suggestion=f'Plain-language guide: {cleaned}',
            provider_request_id=f'fake-{request_id}',
        )


class FakeSpotlightValueCoachingProvider:
    key = FAKE_PROVIDER_KEY

    def generate(self, original: str, *, request_id: str) -> WritingProviderOutcome:
        if '[FAKE:UNKNOWN]' in original:
            return WritingProviderOutcome(
                status='unknown',
                rejection_code='provider_outcome_unknown',
                provider_request_id=f'fake-{request_id}',
            )
        reviewed = ''
        for line in str(original or '').splitlines():
            if line.startswith('Reviewed short wording:'):
                reviewed = line.split(':', 1)[1].strip()
                break
        if not reviewed:
            return WritingProviderOutcome(
                status='failed',
                rejection_code='reviewed_wording_missing',
                provider_request_id=f'fake-{request_id}',
            )
        return WritingProviderOutcome(
            status='succeeded',
            suggestion=reviewed,
            provider_request_id=f'fake-{request_id}',
        )


class FakeTranscriptionAssistanceProvider:
    key = FAKE_PROVIDER_KEY

    def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str,
        mime_type: str,
        request_id: str,
    ) -> TranscriptionProviderOutcome:
        transcript = str(
            os.getenv(
                'GMFN_AI_FAKE_TRANSCRIPT',
                'Set up Spotlight for my shop.',
            )
            or ''
        ).strip()
        if not transcript:
            return TranscriptionProviderOutcome(
                status='failed',
                rejection_code='fake_transcript_missing',
                provider_request_id=f'fake-{request_id}',
            )
        return TranscriptionProviderOutcome(
            status='succeeded',
            transcript=transcript,
            provider_request_id=f'fake-{request_id}',
        )


class OpenAITranscriptionAssistanceProvider:
    key = OPENAI_TRANSCRIPTION_PROVIDER_KEY

    def __init__(self, *, http_client: Optional[httpx.Client] = None):
        self._http_client = http_client
        self._base_url = str(
            os.getenv('GMFN_AI_OPENAI_BASE_URL', 'https://api.openai.com/v1') or ''
        ).rstrip('/')
        self._api_key = str(os.getenv('GMFN_AI_OPENAI_API_KEY', '') or '').strip()
        self._model = str(
            os.getenv('GMFN_AI_OPENAI_TRANSCRIPTION_MODEL', 'gpt-transcribe') or ''
        ).strip()
        self._timeout_seconds = float(
            _limit('GMFN_AI_TRANSCRIPTION_TIMEOUT_SECONDS', 20)
        )

    def transcribe(
        self,
        audio_bytes: bytes,
        *,
        filename: str,
        mime_type: str,
        request_id: str,
    ) -> TranscriptionProviderOutcome:
        upload_filename, upload_mime_type = _normalise_ogg_opus_upload(
            audio_bytes,
            filename=filename,
            mime_type=mime_type,
        )
        headers = {
            'Authorization': f'Bearer {self._api_key}',
            'X-Client-Request-Id': request_id,
        }
        owns_client = self._http_client is None
        client = self._http_client or httpx.Client(timeout=self._timeout_seconds)
        try:
            response = client.post(
                f'{self._base_url}/audio/transcriptions',
                headers=headers,
                data={'model': self._model, 'response_format': 'json'},
                files={'file': (upload_filename, audio_bytes, upload_mime_type)},
                timeout=self._timeout_seconds,
            )
        except (httpx.TimeoutException, httpx.TransportError):
            return TranscriptionProviderOutcome(
                status='unknown',
                rejection_code='provider_outcome_unknown',
            )
        finally:
            if owns_client:
                client.close()
        provider_request_id = str(response.headers.get('x-request-id') or '').strip() or None
        if response.status_code in RETRYABLE_PROVIDER_STATUSES:
            rejection_code = _provider_http_rejection_code(response)
            return TranscriptionProviderOutcome(
                status='failed',
                rejection_code=rejection_code,
                provider_request_id=provider_request_id,
                retryable=rejection_code != 'provider_insufficient_quota',
            )
        if response.status_code < 200 or response.status_code >= 300:
            return TranscriptionProviderOutcome(
                status='failed',
                rejection_code=_provider_http_rejection_code(response),
                provider_request_id=provider_request_id,
            )
        try:
            payload = response.json()
        except ValueError:
            return TranscriptionProviderOutcome(
                status='unknown',
                rejection_code='provider_response_unreadable',
                provider_request_id=provider_request_id,
            )
        transcript = str(payload.get('text') or '').strip() if isinstance(payload, dict) else ''
        if not transcript:
            return TranscriptionProviderOutcome(
                status='unknown',
                rejection_code='provider_response_missing_text',
                provider_request_id=provider_request_id,
            )
        return TranscriptionProviderOutcome(
            status='succeeded',
            transcript=transcript,
            provider_request_id=provider_request_id,
        )


def build_writing_assistance_provider(
    *,
    http_client: Optional[httpx.Client] = None,
    instruction: str = SHOP_UPDATE_REWRITE_INSTRUCTION,
) -> WritingAssistanceProvider:
    provider_key = str(os.getenv('GMFN_AI_WRITING_PROVIDER', FAKE_PROVIDER_KEY) or '').strip()
    if provider_key == FAKE_PROVIDER_KEY:
        return FakeWritingAssistanceProvider()
    if provider_key != OPENAI_PROVIDER_KEY:
        raise AIAssistanceError(
            'provider_not_configured',
            'Writing assistance is temporarily unavailable. Your draft is unchanged.',
            status_code=503,
        )
    if not _flag('GMFN_AI_REAL_PROVIDER_ENABLED'):
        raise AIAssistanceError(
            'real_provider_disabled',
            'Live writing assistance is switched off. Your draft is unchanged.',
            status_code=503,
        )
    if not str(os.getenv('GMFN_AI_OPENAI_API_KEY', '') or '').strip():
        raise AIAssistanceError(
            'provider_credentials_missing',
            'Writing assistance is temporarily unavailable. Your draft is unchanged.',
            status_code=503,
        )
    return OpenAIResponsesWritingProvider(
        http_client=http_client,
        instruction=instruction,
    )


def build_guidance_assistance_provider(
    *, http_client: Optional[httpx.Client] = None
) -> WritingAssistanceProvider:
    provider_key = str(os.getenv('GMFN_AI_GUIDANCE_PROVIDER', FAKE_PROVIDER_KEY) or '').strip()
    if provider_key == FAKE_PROVIDER_KEY:
        return FakeGuidanceAssistanceProvider()
    if provider_key != OPENAI_PROVIDER_KEY:
        raise AIAssistanceError(
            'provider_not_configured',
            'Guidance assistance is temporarily unavailable. The factual reading is unchanged.',
            status_code=503,
        )
    if not _flag('GMFN_AI_REAL_PROVIDER_ENABLED'):
        raise AIAssistanceError(
            'real_provider_disabled',
            'Live guidance assistance is switched off. The factual reading is unchanged.',
            status_code=503,
        )
    if not str(os.getenv('GMFN_AI_OPENAI_API_KEY', '') or '').strip():
        raise AIAssistanceError(
            'provider_credentials_missing',
            'Guidance assistance is temporarily unavailable. The factual reading is unchanged.',
            status_code=503,
        )
    return OpenAIResponsesWritingProvider(
        http_client=http_client,
        instruction=SHOP_ANALYTICS_GUIDANCE_INSTRUCTION,
    )


def build_spotlight_value_coaching_provider(
    *, http_client: Optional[httpx.Client] = None
) -> WritingAssistanceProvider:
    provider_key = str(
        os.getenv(
            'GMFN_AI_SPOTLIGHT_COACHING_PROVIDER',
            os.getenv('GMFN_AI_GUIDANCE_PROVIDER', FAKE_PROVIDER_KEY),
        )
        or ''
    ).strip()
    if provider_key == FAKE_PROVIDER_KEY:
        return FakeSpotlightValueCoachingProvider()
    if provider_key != OPENAI_PROVIDER_KEY:
        raise AIAssistanceError(
            'provider_not_configured',
            'Optional Spotlight wording is unavailable. The reviewed advice is unchanged.',
            status_code=503,
        )
    if not _flag('GMFN_AI_REAL_PROVIDER_ENABLED'):
        raise AIAssistanceError(
            'real_provider_disabled',
            'Live Spotlight wording assistance is switched off. The reviewed advice is unchanged.',
            status_code=503,
        )
    if not str(os.getenv('GMFN_AI_OPENAI_API_KEY', '') or '').strip():
        raise AIAssistanceError(
            'provider_credentials_missing',
            'Optional Spotlight wording is unavailable. The reviewed advice is unchanged.',
            status_code=503,
        )
    return OpenAIResponsesWritingProvider(
        http_client=http_client,
        instruction=SPOTLIGHT_VALUE_COACHING_INSTRUCTION,
    )


def build_transcription_assistance_provider(
    *, http_client: Optional[httpx.Client] = None
) -> TranscriptionAssistanceProvider:
    provider_key = str(
        os.getenv('GMFN_AI_TRANSCRIPTION_PROVIDER', FAKE_PROVIDER_KEY) or ''
    ).strip()
    if provider_key == FAKE_PROVIDER_KEY:
        return FakeTranscriptionAssistanceProvider()
    if provider_key != OPENAI_TRANSCRIPTION_PROVIDER_KEY:
        raise AIAssistanceError(
            'provider_not_configured',
            'Voice transcription is temporarily unavailable. Your recording is unchanged.',
            status_code=503,
        )
    if not _flag('GMFN_AI_REAL_PROVIDER_ENABLED'):
        raise AIAssistanceError(
            'real_provider_disabled',
            'Live voice transcription is switched off. Your recording is unchanged.',
            status_code=503,
        )
    if not str(os.getenv('GMFN_AI_OPENAI_API_KEY', '') or '').strip():
        raise AIAssistanceError(
            'provider_credentials_missing',
            'Voice transcription is temporarily unavailable. Your recording is unchanged.',
            status_code=503,
        )
    return OpenAITranscriptionAssistanceProvider(http_client=http_client)


def _fake_provider(original: str, *, request_id: str) -> tuple[str, Optional[str], Optional[str]]:
    if "[FAKE:UNKNOWN]" in original:
        return "unknown", None, "provider_outcome_unknown"
    if "[FAKE:FAIL]" in original:
        return "failed", None, "provider_failed"
    clean = original.replace("[FAKE:INVENT]", "").strip()
    suggestion = clean if clean.lower().startswith("shop update:") else f"Shop update: {clean}"
    if "[FAKE:INVENT]" in original:
        suggestion = f"{suggestion} Free delivery and all sizes available."
    return "succeeded", suggestion, None


def request_shop_update_assistance(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: int,
    client_request_id: str,
    original_text: str,
    provider: Optional[WritingAssistanceProvider] = None,
) -> dict[str, Any]:
    if not writing_assistance_enabled():
        raise AIAssistanceError(
            'feature_disabled',
            'Writing assistance is switched off. Your draft is unchanged.',
            status_code=503,
        )
    source = str(original_text or '').strip()
    if not source:
        raise AIAssistanceError('empty_draft', 'Write your Shop Update first.')
    if len(source) > 4000:
        raise AIAssistanceError('draft_too_long', 'Keep the Shop Update within 4,000 characters.')
    request_key = str(client_request_id or '').strip()
    if not request_key or len(request_key) > 96:
        raise AIAssistanceError('invalid_request_id', 'Start a new writing-assistance request.')

    now = _now()
    _cleanup_private_content(db, now=now)
    existing = (
        db.query(AIAssistanceAttempt)
        .filter(AIAssistanceAttempt.user_id == int(user_id))
        .filter(AIAssistanceAttempt.feature_key == SHOP_UPDATE_FEATURE)
        .filter(AIAssistanceAttempt.client_request_id == request_key)
        .first()
    )
    fingerprint = source_fingerprint(source)
    if existing is not None:
        if existing.source_fingerprint != fingerprint or int(existing.shop_id) != int(shop_id):
            raise AIAssistanceError(
                'request_identity_conflict',
                'That request belongs to a different draft. Start a new assistance request.',
                status_code=409,
            )
        return _attempt_payload(existing, duplicate=True)

    selected_provider = provider or build_writing_assistance_provider()
    if selected_provider.key == OPENAI_PROVIDER_KEY:
        input_bytes = len(
            f'{SHOP_UPDATE_REWRITE_INSTRUCTION}\n{source}'.encode('utf-8')
        )
        if input_bytes > _limit('GMFN_AI_MAX_INPUT_TOKENS', 2000):
            raise AIAssistanceError(
                'provider_input_ceiling_exceeded',
                'This draft is too long for the writing-assistance pilot. Your draft is unchanged.',
            )

    result_minutes = _limit('GMFN_AI_RESULT_TTL_MINUTES', 15)
    purge_minutes = _limit('GMFN_AI_PRIVATE_CONTENT_TTL_MINUTES', 60)
    attempt = AIAssistanceAttempt(
        user_id=int(user_id),
        clan_id=int(clan_id) if clan_id else None,
        shop_id=int(shop_id),
        feature_key=SHOP_UPDATE_FEATURE,
        client_request_id=request_key,
        source_fingerprint=fingerprint,
        original_text=source,
        suggestion_text=None,
        status='reserved',
        provider_key=selected_provider.key,
        provider_attempt_count=0,
        result_expires_at=now + timedelta(minutes=result_minutes),
        content_purge_after=now + timedelta(minutes=purge_minutes),
        created_at=now,
        updated_at=now,
    )
    db.add(attempt)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        duplicate = (
            db.query(AIAssistanceAttempt)
            .filter(AIAssistanceAttempt.user_id == int(user_id))
            .filter(AIAssistanceAttempt.feature_key == SHOP_UPDATE_FEATURE)
            .filter(AIAssistanceAttempt.client_request_id == request_key)
            .first()
        )
        if duplicate is None:
            raise
        return _attempt_payload(duplicate, duplicate=True)

    attempt_id = int(attempt.id)
    max_submissions = _limit('GMFN_AI_PROVIDER_MAX_SUBMISSIONS', 2)
    while int(attempt.provider_attempt_count or 0) < max_submissions:
        submission_now = _now()
        try:
            reserve_ai_provider_submission(db, user_id=int(user_id), now=submission_now)
        except AIAssistanceError:
            db.rollback()
            if int(attempt.provider_attempt_count or 0) == 0:
                raise
            attempt = db.get(AIAssistanceAttempt, attempt_id)
            if attempt is None:
                raise
            attempt.status = 'failed'
            attempt.rejection_code = 'provider_retry_allowance_exhausted'
            attempt.completed_at = submission_now
            attempt.updated_at = submission_now
            db.add(attempt)
            db.commit()
            db.refresh(attempt)
            return _attempt_payload(attempt)

        attempt.provider_attempt_count = int(attempt.provider_attempt_count or 0) + 1
        attempt.status = 'unknown'
        attempt.rejection_code = 'provider_outcome_unknown'
        attempt.updated_at = submission_now
        db.add(attempt)
        db.commit()
        db.refresh(attempt)

        try:
            outcome = selected_provider.generate(source, request_id=request_key)
        except Exception:
            outcome = WritingProviderOutcome(
                status='unknown',
                rejection_code='provider_adapter_exception',
            )
        attempt.provider_request_id = outcome.provider_request_id
        if outcome.retryable and attempt.provider_attempt_count < max_submissions:
            continue
        if outcome.retryable:
            attempt.status = 'failed'
            attempt.rejection_code = 'provider_retry_exhausted'
            attempt.suggestion_text = None
        elif outcome.status == 'succeeded' and outcome.suggestion is not None:
            fidelity_issues = writing_fidelity_issues(source, outcome.suggestion)
            if fidelity_issues:
                attempt.status = 'rejected'
                attempt.rejection_code = 'meaning_changed'
                attempt.suggestion_text = None
            else:
                attempt.status = 'succeeded'
                attempt.suggestion_text = outcome.suggestion
                attempt.rejection_code = None
        else:
            attempt.status = outcome.status
            attempt.rejection_code = outcome.rejection_code
            attempt.suggestion_text = None
        completed_now = _now()
        attempt.completed_at = completed_now if attempt.status != 'unknown' else None
        attempt.updated_at = completed_now
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
        return _attempt_payload(attempt)

    attempt.status = 'failed'
    attempt.rejection_code = 'provider_retry_exhausted'
    attempt.completed_at = _now()
    attempt.updated_at = attempt.completed_at
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _attempt_payload(attempt)


def request_product_description_assistance(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: int,
    client_request_id: str,
    original_text: str,
    provider: Optional[WritingAssistanceProvider] = None,
) -> dict[str, Any]:
    return _request_text_guidance(
        db,
        user_id=user_id,
        clan_id=clan_id,
        shop_id=shop_id,
        client_request_id=client_request_id,
        context_text=original_text,
        feature_key=PRODUCT_DESCRIPTION_FEATURE,
        feature_enabled=product_description_assistance_enabled(),
        instruction=PRODUCT_DESCRIPTION_REWRITE_INSTRUCTION,
        provider_builder=build_writing_assistance_provider,
        fidelity_validator=writing_fidelity_issues,
        disabled_message=(
            'Optional product-description assistance is switched off. Your draft is unchanged.'
        ),
        empty_message='Write a product or service description first.',
        too_long_message='Keep the product or service description within 4,000 characters.',
        identity_conflict_message=(
            'That request belongs to a different product description. Start a new request.'
        ),
        provider=provider,
    )


def _request_text_guidance(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: int,
    client_request_id: str,
    context_text: str,
    feature_key: str,
    feature_enabled: bool,
    instruction: str,
    provider_builder: Callable[[], WritingAssistanceProvider],
    fidelity_validator: Callable[[str, str], list[str]],
    disabled_message: str,
    empty_message: str,
    too_long_message: str,
    identity_conflict_message: str,
    provider: Optional[WritingAssistanceProvider] = None,
) -> dict[str, Any]:
    if not feature_enabled:
        raise AIAssistanceError(
            'feature_disabled',
            disabled_message,
            status_code=503,
        )
    source = str(context_text or '').strip()
    if not source:
        raise AIAssistanceError('empty_context', empty_message)
    if len(source) > 6000:
        raise AIAssistanceError(
            'context_too_long',
            too_long_message,
        )
    request_key = str(client_request_id or '').strip()
    if not request_key or len(request_key) > 96:
        raise AIAssistanceError('invalid_request_id', 'Start a new guidance request.')

    now = _now()
    _cleanup_private_content(db, now=now)
    existing = (
        db.query(AIAssistanceAttempt)
        .filter(AIAssistanceAttempt.user_id == int(user_id))
        .filter(AIAssistanceAttempt.feature_key == feature_key)
        .filter(AIAssistanceAttempt.client_request_id == request_key)
        .first()
    )
    fingerprint = source_fingerprint(source)
    if existing is not None:
        if existing.source_fingerprint != fingerprint or int(existing.shop_id) != int(shop_id):
            raise AIAssistanceError(
                'request_identity_conflict',
                identity_conflict_message,
                status_code=409,
            )
        return _attempt_payload(existing, duplicate=True)

    selected_provider = provider or provider_builder()
    if selected_provider.key == OPENAI_PROVIDER_KEY:
        input_bytes = len(
            f'{instruction}\n{source}'.encode('utf-8')
        )
        if input_bytes > _limit('GMFN_AI_MAX_INPUT_TOKENS', 2000):
            raise AIAssistanceError(
                'provider_input_ceiling_exceeded',
                too_long_message,
            )

    result_minutes = _limit('GMFN_AI_RESULT_TTL_MINUTES', 15)
    purge_minutes = _limit('GMFN_AI_PRIVATE_CONTENT_TTL_MINUTES', 60)
    attempt = AIAssistanceAttempt(
        user_id=int(user_id),
        clan_id=int(clan_id) if clan_id else None,
        shop_id=int(shop_id),
        feature_key=feature_key,
        client_request_id=request_key,
        source_fingerprint=fingerprint,
        original_text=source,
        suggestion_text=None,
        status='reserved',
        provider_key=selected_provider.key,
        provider_attempt_count=0,
        result_expires_at=now + timedelta(minutes=result_minutes),
        content_purge_after=now + timedelta(minutes=purge_minutes),
        created_at=now,
        updated_at=now,
    )
    db.add(attempt)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        duplicate = (
            db.query(AIAssistanceAttempt)
            .filter(AIAssistanceAttempt.user_id == int(user_id))
            .filter(AIAssistanceAttempt.feature_key == feature_key)
            .filter(AIAssistanceAttempt.client_request_id == request_key)
            .first()
        )
        if duplicate is None:
            raise
        return _attempt_payload(duplicate, duplicate=True)

    attempt_id = int(attempt.id)
    max_submissions = _limit('GMFN_AI_GUIDANCE_MAX_SUBMISSIONS', 1)
    while int(attempt.provider_attempt_count or 0) < max_submissions:
        submission_now = _now()
        try:
            reserve_ai_provider_submission(db, user_id=int(user_id), now=submission_now)
        except AIAssistanceError:
            db.rollback()
            if int(attempt.provider_attempt_count or 0) == 0:
                raise
            attempt = db.get(AIAssistanceAttempt, attempt_id)
            if attempt is None:
                raise
            attempt.status = 'failed'
            attempt.rejection_code = 'provider_retry_allowance_exhausted'
            attempt.completed_at = submission_now
            attempt.updated_at = submission_now
            db.add(attempt)
            db.commit()
            db.refresh(attempt)
            return _attempt_payload(attempt)

        attempt.provider_attempt_count = int(attempt.provider_attempt_count or 0) + 1
        attempt.status = 'unknown'
        attempt.rejection_code = 'provider_outcome_unknown'
        attempt.updated_at = submission_now
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
        try:
            outcome = selected_provider.generate(source, request_id=request_key)
        except Exception:
            outcome = WritingProviderOutcome(
                status='unknown',
                rejection_code='provider_adapter_exception',
            )
        attempt.provider_request_id = outcome.provider_request_id
        if outcome.retryable and attempt.provider_attempt_count < max_submissions:
            continue
        if outcome.retryable:
            attempt.status = 'failed'
            attempt.rejection_code = 'provider_retry_exhausted'
            attempt.suggestion_text = None
        elif outcome.status == 'succeeded' and outcome.suggestion is not None:
            fidelity_issues = fidelity_validator(source, outcome.suggestion)
            if fidelity_issues:
                attempt.status = 'rejected'
                attempt.rejection_code = 'meaning_changed'
                attempt.suggestion_text = None
            else:
                attempt.status = 'succeeded'
                attempt.rejection_code = None
                attempt.suggestion_text = outcome.suggestion
        else:
            attempt.status = outcome.status
            attempt.rejection_code = outcome.rejection_code
            attempt.suggestion_text = None
        completed_now = _now()
        attempt.completed_at = completed_now if attempt.status != 'unknown' else None
        attempt.updated_at = completed_now
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
        return _attempt_payload(attempt)

    attempt.status = 'failed'
    attempt.rejection_code = 'provider_retry_exhausted'
    attempt.completed_at = _now()
    attempt.updated_at = attempt.completed_at
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _attempt_payload(attempt)


def request_shop_analytics_guidance(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: int,
    client_request_id: str,
    context_text: str,
    provider: Optional[WritingAssistanceProvider] = None,
) -> dict[str, Any]:
    return _request_text_guidance(
        db,
        user_id=user_id,
        clan_id=clan_id,
        shop_id=shop_id,
        client_request_id=client_request_id,
        context_text=context_text,
        feature_key=SHOP_ANALYTICS_GUIDANCE_FEATURE,
        feature_enabled=guidance_assistance_enabled(),
        instruction=SHOP_ANALYTICS_GUIDANCE_INSTRUCTION,
        provider_builder=build_guidance_assistance_provider,
        fidelity_validator=writing_fidelity_issues,
        disabled_message=(
            'Optional guidance assistance is switched off. The factual reading is unchanged.'
        ),
        empty_message='Open a factual Shop reading first.',
        too_long_message='This factual reading is too long for the guidance pilot.',
        identity_conflict_message=(
            'That request belongs to a different factual reading. Start a new request.'
        ),
        provider=provider,
    )


def request_spotlight_value_coaching(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: int,
    client_request_id: str,
    context_text: str,
    provider: Optional[WritingAssistanceProvider] = None,
) -> dict[str, Any]:
    return _request_text_guidance(
        db,
        user_id=user_id,
        clan_id=clan_id,
        shop_id=shop_id,
        client_request_id=client_request_id,
        context_text=context_text,
        feature_key=SPOTLIGHT_VALUE_COACHING_FEATURE,
        feature_enabled=spotlight_coaching_assistance_enabled(),
        instruction=SPOTLIGHT_VALUE_COACHING_INSTRUCTION,
        provider_builder=build_spotlight_value_coaching_provider,
        fidelity_validator=spotlight_coaching_fidelity_issues,
        disabled_message=(
            'Optional Spotlight wording is switched off. The reviewed advice is unchanged.'
        ),
        empty_message='Choose Spotlight media and open the reviewed advice first.',
        too_long_message='This Spotlight context is too long for the optional wording pilot.',
        identity_conflict_message=(
            'That request belongs to a different Spotlight draft. Start a new request.'
        ),
        provider=provider,
    )


def _request_transcription_assistance(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: Optional[int],
    feature_key: str,
    client_request_id: str,
    audio_bytes: bytes,
    filename: str,
    mime_type: str,
    duration_seconds: float,
    provider: Optional[TranscriptionAssistanceProvider] = None,
) -> dict[str, Any]:
    if not transcription_assistance_enabled():
        raise AIAssistanceError(
            'feature_disabled',
            'Voice transcription is switched off. Your recording is unchanged.',
            status_code=503,
        )
    request_key = str(client_request_id or '').strip()
    if not request_key or len(request_key) > 96:
        raise AIAssistanceError('invalid_request_id', 'Start a new transcription request.')
    audio = bytes(audio_bytes or b'')
    max_audio_bytes = _limit('GMFN_AI_TRANSCRIPTION_MAX_BYTES', 10 * 1024 * 1024)
    if not audio:
        raise AIAssistanceError('empty_audio', 'Record a voice answer first.')
    if len(audio) > max_audio_bytes:
        raise AIAssistanceError(
            'audio_too_large',
            'Keep the voice answer within the 10 MB pilot limit.',
        )
    try:
        duration = float(duration_seconds)
    except (TypeError, ValueError):
        duration = 0
    max_duration = float(_limit('GMFN_AI_TRANSCRIPTION_MAX_SECONDS', 30))
    if duration <= 0 or duration > max_duration:
        raise AIAssistanceError(
            'invalid_audio_duration',
            f'Keep the voice answer within {int(max_duration)} seconds.',
        )
    resolved_filename, resolved_mime = _normalise_ogg_opus_upload(
        audio,
        filename=filename,
        mime_type=mime_type,
    )
    allowed_mime_types = {
        'audio/webm',
        'audio/ogg',
        'audio/mp4',
        'audio/mpeg',
        'audio/wav',
        'audio/x-m4a',
    }
    if resolved_mime not in allowed_mime_types:
        raise AIAssistanceError(
            'unsupported_audio_type',
            'Use a normal phone voice recording and try again.',
        )
    fingerprint = source_fingerprint_bytes(
        audio,
        context=f'{resolved_mime}:{duration:.3f}',
    )

    now = _now()
    _cleanup_private_content(db, now=now)
    existing = (
        db.query(AIAssistanceAttempt)
        .filter(AIAssistanceAttempt.user_id == int(user_id))
        .filter(AIAssistanceAttempt.feature_key == feature_key)
        .filter(AIAssistanceAttempt.client_request_id == request_key)
        .first()
    )
    if existing is not None:
        if (
            existing.source_fingerprint != fingerprint
            or int(existing.shop_id or 0) != int(shop_id or 0)
            or int(existing.clan_id or 0) != int(clan_id or 0)
        ):
            raise AIAssistanceError(
                'request_identity_conflict',
                'That request belongs to a different recording. Start a new transcription request.',
                status_code=409,
            )
        return _attempt_payload(existing, duplicate=True)

    selected_provider = provider or build_transcription_assistance_provider()
    result_minutes = _limit('GMFN_AI_RESULT_TTL_MINUTES', 15)
    purge_minutes = _limit('GMFN_AI_PRIVATE_CONTENT_TTL_MINUTES', 60)
    attempt = AIAssistanceAttempt(
        user_id=int(user_id),
        clan_id=int(clan_id) if clan_id else None,
        shop_id=int(shop_id) if shop_id else None,
        feature_key=feature_key,
        client_request_id=request_key,
        source_fingerprint=fingerprint,
        original_text=(
            f'Voice answer: {resolved_filename}; {resolved_mime}; '
            f'{duration:.2f} seconds; {len(audio)} bytes'
        ),
        suggestion_text=None,
        status='reserved',
        provider_key=selected_provider.key,
        provider_attempt_count=0,
        result_expires_at=now + timedelta(minutes=result_minutes),
        content_purge_after=now + timedelta(minutes=purge_minutes),
        created_at=now,
        updated_at=now,
    )
    db.add(attempt)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        duplicate = (
            db.query(AIAssistanceAttempt)
            .filter(AIAssistanceAttempt.user_id == int(user_id))
            .filter(AIAssistanceAttempt.feature_key == feature_key)
            .filter(AIAssistanceAttempt.client_request_id == request_key)
            .first()
        )
        if duplicate is None:
            raise
        if (
            duplicate.source_fingerprint != fingerprint
            or int(duplicate.shop_id or 0) != int(shop_id or 0)
            or int(duplicate.clan_id or 0) != int(clan_id or 0)
        ):
            raise AIAssistanceError(
                'request_identity_conflict',
                'That request belongs to a different recording. Start a new transcription request.',
                status_code=409,
            )
        return _attempt_payload(duplicate, duplicate=True)

    attempt_id = int(attempt.id)
    max_submissions = _limit('GMFN_AI_TRANSCRIPTION_MAX_SUBMISSIONS', 1)
    while int(attempt.provider_attempt_count or 0) < max_submissions:
        submission_now = _now()
        try:
            reserve_ai_provider_submission(db, user_id=int(user_id), now=submission_now)
        except AIAssistanceError:
            db.rollback()
            if int(attempt.provider_attempt_count or 0) == 0:
                raise
            attempt = db.get(AIAssistanceAttempt, attempt_id)
            if attempt is None:
                raise
            attempt.status = 'failed'
            attempt.rejection_code = 'provider_retry_allowance_exhausted'
            attempt.completed_at = submission_now
            attempt.updated_at = submission_now
            db.add(attempt)
            db.commit()
            db.refresh(attempt)
            return _attempt_payload(attempt)

        attempt.provider_attempt_count = int(attempt.provider_attempt_count or 0) + 1
        attempt.status = 'unknown'
        attempt.rejection_code = 'provider_outcome_unknown'
        attempt.updated_at = submission_now
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
        try:
            outcome = selected_provider.transcribe(
                audio,
                filename=resolved_filename,
                mime_type=resolved_mime,
                request_id=request_key,
            )
        except Exception:
            outcome = TranscriptionProviderOutcome(
                status='unknown',
                rejection_code='provider_adapter_exception',
            )
        attempt.provider_request_id = outcome.provider_request_id
        if outcome.retryable and attempt.provider_attempt_count < max_submissions:
            continue
        if outcome.retryable:
            attempt.status = 'failed'
            attempt.rejection_code = (
                f'{outcome.rejection_code}_retry_exhausted'
                if outcome.rejection_code
                else 'provider_retry_exhausted'
            )
            attempt.suggestion_text = None
        elif outcome.status == 'succeeded' and outcome.transcript is not None:
            transcript = str(outcome.transcript or '').strip()
            if not transcript or len(transcript) > 4000:
                attempt.status = 'rejected'
                attempt.rejection_code = 'transcript_unusable'
                attempt.suggestion_text = None
            else:
                attempt.status = 'succeeded'
                attempt.rejection_code = None
                attempt.suggestion_text = transcript
        else:
            attempt.status = outcome.status
            attempt.rejection_code = outcome.rejection_code
            attempt.suggestion_text = None
        completed_now = _now()
        attempt.completed_at = completed_now if attempt.status != 'unknown' else None
        attempt.updated_at = completed_now
        db.add(attempt)
        db.commit()
        db.refresh(attempt)
        return _attempt_payload(attempt)

    attempt.status = 'failed'
    attempt.rejection_code = 'provider_retry_exhausted'
    attempt.completed_at = _now()
    attempt.updated_at = attempt.completed_at
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return _attempt_payload(attempt)


def request_spotlight_transcription(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    shop_id: int,
    client_request_id: str,
    audio_bytes: bytes,
    filename: str,
    mime_type: str,
    duration_seconds: float,
    provider: Optional[TranscriptionAssistanceProvider] = None,
) -> dict[str, Any]:
    return _request_transcription_assistance(
        db,
        user_id=user_id,
        clan_id=clan_id,
        shop_id=shop_id,
        feature_key=SPOTLIGHT_TRANSCRIPTION_FEATURE,
        client_request_id=client_request_id,
        audio_bytes=audio_bytes,
        filename=filename,
        mime_type=mime_type,
        duration_seconds=duration_seconds,
        provider=provider,
    )


def request_personal_assistant_transcription(
    db: Session,
    *,
    user_id: int,
    clan_id: Optional[int],
    client_request_id: str,
    audio_bytes: bytes,
    filename: str,
    mime_type: str,
    duration_seconds: float,
    provider: Optional[TranscriptionAssistanceProvider] = None,
) -> dict[str, Any]:
    return _request_transcription_assistance(
        db,
        user_id=user_id,
        clan_id=clan_id,
        shop_id=None,
        feature_key=PERSONAL_ASSISTANT_TRANSCRIPTION_FEATURE,
        client_request_id=client_request_id,
        audio_bytes=audio_bytes,
        filename=filename,
        mime_type=mime_type,
        duration_seconds=duration_seconds,
        provider=provider,
    )
