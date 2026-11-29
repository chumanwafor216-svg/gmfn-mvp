from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import text

from run_ai_live_acceptance import (
    CapturingClient,
    TEXT_INPUT_USD_PER_MILLION,
    TEXT_OUTPUT_USD_PER_MILLION,
    _require_safe_temporary_path,
    _run_migrations,
    _seed_isolated_owner,
)


def _arguments() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description='Run exactly two bounded GSN live text-provider acceptance calls.'
    )
    parser.add_argument('--database', required=True, type=Path)
    parser.add_argument('--result', required=True, type=Path)
    parser.add_argument('--budget-usd', type=float, default=1.0)
    parser.add_argument('--text-model', default='gpt-6.2-sol')
    return parser.parse_args()


def _configure_environment(args: argparse.Namespace, database_path: Path) -> None:
    if not str(os.getenv('GMFN_AI_OPENAI_API_KEY', '') or '').strip():
        raise RuntimeError('GMFN_AI_OPENAI_API_KEY is missing from this process.')
    os.environ.update(
        {
            'DATABASE_URL': f'sqlite:///{database_path.as_posix()}',
            'GMFN_AI_ASSISTANCE_ENABLED': '1',
            'GMFN_AI_SHOP_UPDATE_ENABLED': '1',
            'GMFN_AI_GUIDANCE_ENABLED': '1',
            'GMFN_AI_SPOTLIGHT_COACHING_ENABLED': '1',
            'GMFN_AI_REAL_PROVIDER_ENABLED': '1',
            'GMFN_AI_WRITING_PROVIDER': 'openai_responses',
            'GMFN_AI_GUIDANCE_PROVIDER': 'openai_responses',
            'GMFN_AI_SPOTLIGHT_COACHING_PROVIDER': 'openai_responses',
            'GMFN_AI_OPENAI_MODEL': args.text_model,
            'GMFN_AI_MEMBER_DAILY_LIMIT': '2',
            'GMFN_AI_GLOBAL_DAILY_LIMIT': '2',
            'GMFN_AI_TOTAL_PILOT_LIMIT': '2',
            'GMFN_AI_PILOT_PERIOD_KEY': 'founder-live-20261129',
            'GMFN_AI_PROVIDER_MAX_SUBMISSIONS': '1',
            'GMFN_AI_MAX_INPUT_TOKENS': '2000',
            'GMFN_AI_MAX_OUTPUT_TOKENS': '300',
            'GMFN_AI_PROVIDER_TIMEOUT_SECONDS': '30',
        }
    )


def _usage_cost(calls: list[dict[str, object]]) -> dict[str, object]:
    input_tokens = 0
    output_tokens = 0
    for call in calls:
        usage = call.get('usage') or {}
        if not isinstance(usage, dict):
            continue
        input_tokens += int(usage.get('input_tokens') or usage.get('prompt_tokens') or 0)
        output_tokens += int(
            usage.get('output_tokens') or usage.get('completion_tokens') or 0
        )
    cost = (
        input_tokens * TEXT_INPUT_USD_PER_MILLION
        + output_tokens * TEXT_OUTPUT_USD_PER_MILLION
    ) / 1_000_000
    return {
        'input_tokens_reported': input_tokens,
        'output_tokens_reported': output_tokens,
        'calculated_total_usd': round(cost, 8),
        'pricing_basis': {
            'input_usd_per_million': TEXT_INPUT_USD_PER_MILLION,
            'output_usd_per_million': TEXT_OUTPUT_USD_PER_MILLION,
        },
    }


def main() -> int:
    args = _arguments()
    backend_root = Path(__file__).resolve().parents[1]
    database_path = _require_safe_temporary_path(args.database, label='Database')
    result_path = _require_safe_temporary_path(args.result, label='Result')
    if database_path.exists():
        raise RuntimeError('Refusing to reuse an existing acceptance database.')
    database_path.parent.mkdir(parents=True, exist_ok=True)
    result_path.parent.mkdir(parents=True, exist_ok=True)

    conservative_max_usd = 2 * (
        2000 * TEXT_INPUT_USD_PER_MILLION
        + 300 * TEXT_OUTPUT_USD_PER_MILLION
    ) / 1_000_000
    if args.budget_usd <= 0 or conservative_max_usd > args.budget_usd:
        raise RuntimeError('Configured request ceilings exceed the authorised budget.')

    _configure_environment(args, database_path)
    sys.path.insert(0, str(backend_root))
    from app.db.database import SessionLocal, engine
    from app.services.ai_writing_assistance_service import (
        OpenAIResponsesWritingProvider,
        SHOP_UPDATE_REWRITE_INSTRUCTION,
        SPOTLIGHT_VALUE_COACHING_INSTRUCTION,
        request_shop_update_assistance,
        request_spotlight_value_coaching,
    )

    _run_migrations(backend_root, os.environ['DATABASE_URL'])
    _seed_isolated_owner(engine)
    client = CapturingClient()
    started_at = datetime.now(timezone.utc)
    try:
        with SessionLocal() as database:
            coaching = request_spotlight_value_coaching(
                database,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='live-spotlight-coaching-final-001',
                context_text=(
                    'Product: Mama Ada liquid soap\n'
                    'Saved product detail: For household cleaning\n'
                    'Current seller message: Mama Ada liquid soap. Price is GBP 15. '
                    'Ask about sizes.\n'
                    'Selected media type: video\n'
                    'Reviewed short wording: Mama Ada liquid soap: show it cleaning a '
                    'genuinely greasy cooking pot using a normal smartphone. Price is '
                    'GBP 15. Ask about sizes.\n'
                    'The selected media has not been inspected or verified by AI.'
                ),
                provider=OpenAIResponsesWritingProvider(
                    http_client=client,
                    instruction=SPOTLIGHT_VALUE_COACHING_INSTRUCTION,
                ),
            )
            wording = request_shop_update_assistance(
                database,
                user_id=1,
                clan_id=1,
                shop_id=101,
                client_request_id='live-advert-wording-final-001',
                original_text=(
                    'Mama Ada liquid soap. Price is GBP 15. Ask about sizes. '
                    'No performance guarantee is offered.'
                ),
                provider=OpenAIResponsesWritingProvider(
                    http_client=client,
                    instruction=SHOP_UPDATE_REWRITE_INSTRUCTION,
                ),
            )

        with engine.begin() as connection:
            allowances = [
                dict(row._mapping)
                for row in connection.execute(
                    text(
                        'SELECT scope_type, scope_id, period_key, used_count, limit_count '
                        'FROM ai_assistance_allowances ORDER BY scope_type, scope_id'
                    )
                )
            ]
            attempts = [
                dict(row._mapping)
                for row in connection.execute(
                    text(
                        'SELECT feature_key, status, provider_key, provider_attempt_count, '
                        'rejection_code FROM ai_assistance_attempts ORDER BY id'
                    )
                )
            ]
    finally:
        client.close()
        engine.dispose()

    if len(client.calls) != 2:
        raise RuntimeError(f'Expected exactly 2 provider calls, observed {len(client.calls)}.')
    cost = _usage_cost(client.calls)
    if float(cost['calculated_total_usd']) > args.budget_usd:
        raise RuntimeError('Calculated provider usage exceeded the authorised budget.')
    report = {
        'started_at_utc': started_at.isoformat(),
        'completed_at_utc': datetime.now(timezone.utc).isoformat(),
        'production_data_used': False,
        'database': str(database_path),
        'model': args.text_model,
        'authorised_budget_usd': args.budget_usd,
        'conservative_max_usd_before_run': round(conservative_max_usd, 8),
        'provider_calls': client.calls,
        'results': {'spotlight_coaching': coaching, 'advert_wording': wording},
        'allowances': allowances,
        'attempts': attempts,
        'cost': cost,
        'public_activation_changed': False,
        'automatic_top_up_changed': False,
    }
    result_path.write_text(json.dumps(report, indent=2, default=str), encoding='utf-8')
    print(
        json.dumps(
            {
                'result_file': str(result_path),
                'provider_calls': len(client.calls),
                'calculated_total_usd': cost['calculated_total_usd'],
                'spotlight_status': coaching['status'],
                'writing_status': wording['status'],
            },
            indent=2,
        )
    )
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
