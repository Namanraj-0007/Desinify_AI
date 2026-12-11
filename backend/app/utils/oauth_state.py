"""Signed, short-lived OAuth state values for CSRF protection."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta, timezone

from app.config.settings import settings
from app.services.mongo import get_collection


STATE_TTL_SECONDS = 600
oauth_states = get_collection('oauth_states')


def create_oauth_state(provider: str, callback_mode: str = 'client') -> str:
    if callback_mode not in {'client', 'server'}:
        raise ValueError('Invalid OAuth callback mode')
    payload = f'{provider}:{callback_mode}:{int(time.time())}:{secrets.token_urlsafe(24)}'
    encoded = base64.urlsafe_b64encode(payload.encode('utf-8')).decode('ascii').rstrip('=')
    signature = hmac.new(settings.jwt_secret.encode('utf-8'), encoded.encode('ascii'), hashlib.sha256).digest()
    signature_text = base64.urlsafe_b64encode(signature).decode('ascii').rstrip('=')
    return f'{encoded}.{signature_text}'


def validate_oauth_state(state: str, provider: str) -> str:
    try:
        encoded, supplied_signature = state.split('.', 1)
        expected_signature = hmac.new(
            settings.jwt_secret.encode('utf-8'), encoded.encode('ascii'), hashlib.sha256
        ).digest()
        padded_signature = supplied_signature + '=' * (-len(supplied_signature) % 4)
        actual_signature = base64.urlsafe_b64decode(padded_signature.encode('ascii'))
        if not hmac.compare_digest(expected_signature, actual_signature):
            raise ValueError('OAuth state is invalid')

        payload_bytes = base64.urlsafe_b64decode((encoded + '=' * (-len(encoded) % 4)).encode('ascii'))
        payload_provider, callback_mode, issued_at, nonce = payload_bytes.decode('utf-8').split(':', 3)
        age = int(time.time()) - int(issued_at)
        if payload_provider != provider or not nonce or callback_mode not in {'client', 'server'}:
            raise ValueError('OAuth state is invalid')
        if age < -30 or age > STATE_TTL_SECONDS:
            raise ValueError('OAuth state has expired')
        return callback_mode
    except ValueError:
        raise
    except Exception as exc:
        raise ValueError('OAuth state is invalid') from exc


async def store_oauth_state(state: str, provider: str) -> None:
    mode = validate_oauth_state(state, provider)
    now = datetime.now(timezone.utc)
    await oauth_states.insert_one({
        'state_hash': hashlib.sha256(state.encode('utf-8')).hexdigest(),
        'provider': provider,
        'callback_mode': mode,
        'expires_at': now + timedelta(seconds=STATE_TTL_SECONDS),
    })


async def consume_oauth_state(state: str, provider: str) -> str:
    mode = validate_oauth_state(state, provider)
    result = await oauth_states.delete_one({
        'state_hash': hashlib.sha256(state.encode('utf-8')).hexdigest(),
        'provider': provider,
    })
    if result.deleted_count != 1:
        raise ValueError('OAuth state is invalid or has already been used')
    return mode
