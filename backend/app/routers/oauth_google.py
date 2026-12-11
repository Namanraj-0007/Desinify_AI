import logging
import urllib.parse

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse

from app.config.settings import settings
from app.services.auth_service import get_or_create_user_by_google, issue_token_for_user
from app.services.oauth_google_service import build_google_oauth_flow
from app.utils.oauth_state import consume_oauth_state, store_oauth_state

logger = logging.getLogger(__name__)
router = APIRouter(prefix='/auth/google', tags=['auth-google'])


@router.get('/start')
async def google_start(request: Request) -> dict:
    if not settings.google_oauth_client_id or not settings.google_oauth_client_secret:
        return {
            'configured': False,
            'authorization_url': None,
            'message': 'Google sign in is not configured on this server.',
        }

    flow = build_google_oauth_flow(request)
    authorization_url, state = flow.authorization_url(
        settings.google_oauth_authorize_url,
        access_type='offline',
        include_granted_scopes='true',
        prompt='consent',
    )
    await store_oauth_state(state, 'google')
    return {'configured': True, 'authorization_url': authorization_url, 'state': state}


@router.get('/callback')
async def google_callback(
    request: Request,
    code: str = '',
    state: str = '',
    error: str = '',
):
    try:
        callback_mode = await consume_oauth_state(state, 'google')
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    def fail(message: str):
        if callback_mode == 'server':
            return RedirectResponse(
                url=f"{settings.frontend_url.rstrip('/')}/auth/callback?error={urllib.parse.quote(message)}",
                status_code=302,
            )
        raise HTTPException(status_code=400, detail=message)

    if error:
        return fail(f'Google sign in was cancelled or denied: {error}')
    if not settings.google_oauth_client_id or not settings.google_oauth_client_secret:
        return fail('Google sign in is not configured on this server.')
    if not code:
        return fail('Google authorization code is missing.')

    try:
        flow = build_google_oauth_flow(request)
        await flow.fetch_token(code=code)
        userinfo = await flow.get_userinfo(flow.credentials)
        email = userinfo.get('email')
        if not email or userinfo.get('email_verified') is not True:
            return fail('Google did not provide a verified email address.')

        user = await get_or_create_user_by_google(
            name=userinfo.get('name') or userinfo.get('given_name') or 'Google User',
            email=email,
        )
        token = issue_token_for_user(user)
        if callback_mode == 'server':
            return RedirectResponse(
                url=f"{settings.frontend_url.rstrip('/')}/auth/callback#token={urllib.parse.quote(token)}",
                status_code=302,
            )
        return {'access_token': token, 'token_type': 'bearer'}
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception('Google OAuth callback failed')
        return fail('Google sign in could not be completed. Please try again.')
