import asyncio

import pytest

from app.services.auth_service import login_user, signup_user
from app.services.mongo import get_collection, set_mongo_fallback_enabled


def test_signup_persists_hashed_credentials_and_login_uses_normalized_email():
    set_mongo_fallback_enabled(True)
    users = get_collection('users')
    users._get_target()._docs.clear()

    async def exercise_flow():
        await users.create_index('email', unique=True)
        signup_token = await signup_user('  Ada Lovelace  ', ' ADA@example.com ', 'correct horse')
        stored = await users.find_one({'email': 'ada@example.com'})

        assert stored is not None
        assert stored['name'] == 'Ada Lovelace'
        assert stored['provider'] == 'credentials'
        assert stored['hashed_password'] != 'correct horse'
        assert 'correct horse' not in stored.values()

        login_token = await login_user('ADA@example.com', 'correct horse')
        assert signup_token.count('.') == 2
        assert login_token.count('.') == 2

        with pytest.raises(ValueError, match='already exists'):
            await signup_user('Another Ada', 'ada@example.com', 'different password')
        with pytest.raises(ValueError, match='Email or password is incorrect'):
            await login_user('ada@example.com', 'wrong password')
        with pytest.raises(ValueError, match='Email or password is incorrect'):
            await login_user('missing@example.com', 'wrong password')

    asyncio.run(exercise_flow())
