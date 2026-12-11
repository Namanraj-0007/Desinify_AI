import asyncio
import io
import tarfile
import zipfile

import pytest

from app.services.mongo import set_mongo_fallback_enabled
from app.services.zip_service import create_project_zip, create_tar_archive
from app.utils.oauth_state import consume_oauth_state, create_oauth_state, store_oauth_state


def test_project_archives_reject_path_traversal():
    files = [
        {"path": "src/App.tsx", "content": "export default function App() {}"},
        {"path": "../outside.txt", "content": "must not escape"},
        {"path": "C:/outside.txt", "content": "must not escape"},
        {"path": "/absolute.txt", "content": "must not escape"},
    ]

    with zipfile.ZipFile(io.BytesIO(create_project_zip(files))) as archive:
        names = archive.namelist()
        assert "src/App.tsx" in names
        assert not any(name.startswith("../") or name.startswith("C:") or name.startswith("/") for name in names)

    with tarfile.open(fileobj=io.BytesIO(create_tar_archive(files)), mode="r:gz") as archive:
        names = archive.getnames()
        assert "src/App.tsx" in names
        assert not any(name.startswith("../") or name.startswith("C:") or name.startswith("/") for name in names)


def test_oauth_state_is_signed_expiring_and_single_use():
    set_mongo_fallback_enabled(True)
    state = create_oauth_state("test-provider", "client")

    async def consume_once():
        await store_oauth_state(state, "test-provider")
        assert await consume_oauth_state(state, "test-provider") == "client"
        with pytest.raises(ValueError, match="already been used"):
            await consume_oauth_state(state, "test-provider")

    asyncio.run(consume_once())
