from __future__ import annotations

from typing import Any, Dict, Optional
from types import SimpleNamespace

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.config.settings import settings


class InMemoryCursor:
    def __init__(self, docs: list[Dict[str, Any]], filter_fn=None, projection=None):
        self._docs = docs
        self._filter_fn = filter_fn
        self._projection = projection
        self._sorted = False

    def sort(self, field: str, direction: int = 1):
        self._docs = sorted(
            self._docs,
            key=lambda doc: doc.get(field, ''),
            reverse=direction < 0,
        )
        self._sorted = True
        return self

    def _matches(self, doc: Dict[str, Any]) -> bool:
        if self._filter_fn is None:
            return True
        return self._filter_fn(doc)

    async def __aiter__(self):
        for doc in self._docs:
            if self._matches(doc):
                yield self._project(doc)

    def _project(self, doc: Dict[str, Any]) -> Dict[str, Any]:
        if self._projection is None:
            return dict(doc)
        return {k: doc[k] for k in self._projection if k in doc}

    def limit(self, count: int):
        self._docs = self._docs[:count]
        return self

    def skip(self, count: int):
        self._docs = self._docs[count:]
        return self

    async def to_list(self, length: Optional[int] = None) -> list[Dict[str, Any]]:
        results = []
        async for doc in self:
            results.append(doc)
            if length is not None and len(results) >= length:
                break
        return results


class InMemoryCollection:
    def __init__(self, name: str):
        self.name = name
        self._docs: list[Dict[str, Any]] = []
        self._unique_indexes: list[tuple[str, ...]] = []

    def _check_unique(self, document: Dict[str, Any], exclude_id: Any = None) -> None:
        for fields in self._unique_indexes:
            values = tuple(document.get(field) for field in fields)
            if any(value is None for value in values):
                continue
            for existing in self._docs:
                if existing.get('_id') == exclude_id:
                    continue
                if tuple(existing.get(field) for field in fields) == values:
                    raise DuplicateKeyError(f'Duplicate value for unique index {fields}')

    def _matches(self, doc: Dict[str, Any], filter_spec: Optional[Dict[str, Any]]) -> bool:
        if not filter_spec:
            return True
        for key, expected in filter_spec.items():
            if key == '$or':
                if any(self._matches(doc, part) for part in expected):
                    return True
                continue
            if key == '_id':
                if doc.get('_id') != expected:
                    return False
                continue
            if doc.get(key) != expected:
                return False
        return True

    async def find_one(self, filter_spec: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None):
        for doc in self._docs:
            if self._matches(doc, filter_spec):
                return self._project(doc, projection)
        return None

    async def insert_one(self, document: Dict[str, Any]):
        doc = dict(document)
        doc.setdefault('_id', ObjectId())
        self._check_unique(doc)
        self._docs.append(doc)
        return SimpleNamespace(inserted_id=doc['_id'])

    async def update_one(self, filter_spec: Optional[Dict[str, Any]], update: Dict[str, Any], upsert: bool = False):
        match = None
        for doc in self._docs:
            if self._matches(doc, filter_spec):
                match = doc
                break

        if match is None:
            if not upsert:
                return SimpleNamespace(matched_count=0, modified_count=0)
            doc = {}
            if filter_spec:
                for key, val in filter_spec.items():
                    if key != '$or':
                        doc[key] = val
            new_doc = {**doc, **update.get('$set', {})}
            new_doc.setdefault('_id', ObjectId())
            self._docs.append(new_doc)
            return SimpleNamespace(matched_count=1, modified_count=1)

        for key, value in update.get('$set', {}).items():
            match[key] = value
        self._check_unique(match, exclude_id=match.get('_id'))
        return SimpleNamespace(matched_count=1, modified_count=1)

    async def delete_one(self, filter_spec: Optional[Dict[str, Any]]):
        for idx, doc in enumerate(self._docs):
            if self._matches(doc, filter_spec):
                del self._docs[idx]
                return SimpleNamespace(deleted_count=1)
        return SimpleNamespace(deleted_count=0)

    async def count_documents(self, filter_spec: Optional[Dict[str, Any]] = None):
        return sum(1 for doc in self._docs if self._matches(doc, filter_spec))

    async def create_index(self, *args, **kwargs):
        if kwargs.get('unique'):
            keys = args[0] if args else None
            if isinstance(keys, str):
                fields = (keys,)
            elif isinstance(keys, list):
                fields = tuple(key for key, _direction in keys)
            else:
                fields = ()
            if fields:
                for index, existing in enumerate(self._docs):
                    self._check_unique(existing, exclude_id=existing.get('_id'))
                if fields not in self._unique_indexes:
                    self._unique_indexes.append(fields)
        return 'in_memory_index'

    def find(self, filter_spec: Optional[Dict[str, Any]] = None, projection: Optional[Dict[str, Any]] = None):
        docs = [self._project(doc, projection) for doc in self._docs if self._matches(doc, filter_spec)]
        return InMemoryCursor(docs)

    def _project(self, doc: Dict[str, Any], projection: Optional[Dict[str, Any]]):
        if projection is None:
            return dict(doc)
        return {k: doc[k] for k in projection if k in doc}


class InMemoryDatabase:
    def __init__(self):
        self._collections: Dict[str, InMemoryCollection] = {}

    def __getitem__(self, name: str) -> InMemoryCollection:
        if name not in self._collections:
            self._collections[name] = InMemoryCollection(name)
        return self._collections[name]


class InMemoryClient:
    def __init__(self):
        self._dbs: Dict[str, InMemoryDatabase] = {}

    def __getitem__(self, name: str) -> InMemoryDatabase:
        if name not in self._dbs:
            self._dbs[name] = InMemoryDatabase()
        return self._dbs[name]

    class Admin:
        async def command(self, *args, **kwargs):
            return {'ok': 1}

    @property
    def admin(self):
        return self.Admin()


_client: Optional[AsyncIOMotorClient | InMemoryClient] = None
_db: Optional[AsyncIOMotorDatabase | InMemoryDatabase] = None
_fallback_enabled = False


def set_mongo_fallback_enabled(enabled: bool) -> None:
    global _fallback_enabled, _client, _db
    _fallback_enabled = enabled
    if enabled and not isinstance(_client, InMemoryClient):
        _client = InMemoryClient()
        _db = _client['default']


def get_client() -> AsyncIOMotorClient | InMemoryClient:
    """Return a singleton Motor client or the in-memory fallback client."""
    global _client, _db
    if _fallback_enabled:
        if _client is None:
            _client = InMemoryClient()
            _db = _client['default']
        return _client

    if _client is None:
        try:
            _client = AsyncIOMotorClient(settings.mongodb_uri, serverSelectionTimeoutMS=2500, connectTimeoutMS=2500)
            _db = _client[settings.database_name]
        except Exception:
            set_mongo_fallback_enabled(True)
            _client = InMemoryClient()
            _db = _client['default']
    return _client


def get_db() -> AsyncIOMotorDatabase | InMemoryDatabase:
    global _db
    if _db is None:
        get_client()
    return _db  # type: ignore[return-value]


def users_collection():
    return get_db()['users']


def projects_collection():
    return get_db()['projects']




class DynamicCollectionProxy:
    """Proxy that dynamically resolves the collection from the active database."""
    def __init__(self, name: str):
        self._name = name

    def _get_target(self) -> Any:
        return get_db()[self._name]

    def __getattr__(self, item: str) -> Any:
        return getattr(self._get_target(), item)

    def __getitem__(self, item: str) -> Any:
        return self._get_target()[item]


def get_collection(name: str) -> DynamicCollectionProxy:
    """Return a dynamic proxy for the named collection that always targets the active DB."""
    return DynamicCollectionProxy(name)
