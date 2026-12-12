import asyncio
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest
from bson import ObjectId
from fastapi import HTTPException

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.routers import code_generation, figma
from app.schemas.code_generation import FileOutput, SaveGenerationRequest


class FakeCollection:
    def __init__(self, documents):
        self.documents = documents
        self.inserted = []

    async def find_one(self, query, _projection=None):
        return next((doc for doc in self.documents if all(doc.get(key) == value for key, value in query.items())), None)

    async def count_documents(self, query):
        return sum(all(doc.get(key) == value for key, value in query.items()) for doc in self.documents)

    async def insert_one(self, document):
        document['_id'] = ObjectId()
        self.inserted.append(document)
        self.documents.append(document)
        return SimpleNamespace(inserted_id=document['_id'])


def test_editor_save_creates_owned_immutable_version(monkeypatch):
    generation_id = ObjectId()
    collection = FakeCollection([{
        '_id': generation_id,
        'user_id': 'owner-1',
        'project_id': 'project-1',
        'project_name': 'Prototype',
        'framework': 'react',
        'typescript': True,
        'tailwind': True,
        'frame_ids': ['frame-1'],
        'version_number': 1,
        'files': [{'path': 'src/App.tsx', 'content': 'old'}],
        'folder_structure': ['src'],
    }])
    monkeypatch.setattr(code_generation, 'code_generations_collection', collection)

    result = asyncio.run(code_generation.save_generation(
        SaveGenerationRequest(generation_id=str(generation_id), files=[
            FileOutput(path='src/App.tsx', content='export default 1'),
            FileOutput(path='src/components/Card.tsx', content='export default 2'),
        ]),
        user_id='owner-1',
    ))

    assert result.generation_id != str(generation_id)
    assert result.files[0].content == 'export default 1'
    assert collection.inserted[0]['version_number'] == 2
    assert collection.inserted[0]['folder_structure'] == ['src', 'src/components']
    assert collection.documents[0]['files'][0]['content'] == 'old'


def test_editor_save_rejects_unsafe_paths_and_other_users(monkeypatch):
    generation_id = ObjectId()
    collection = FakeCollection([{'_id': generation_id, 'user_id': 'owner-1', 'project_id': 'project-1'}])
    monkeypatch.setattr(code_generation, 'code_generations_collection', collection)

    with pytest.raises(HTTPException) as unsafe:
        asyncio.run(code_generation.save_generation(
            SaveGenerationRequest(generation_id=str(generation_id), files=[FileOutput(path='src/../secret.ts', content='bad')]),
            user_id='owner-1',
        ))
    assert unsafe.value.status_code == 422

    with pytest.raises(HTTPException) as denied:
        asyncio.run(code_generation.save_generation(
            SaveGenerationRequest(generation_id=str(generation_id), files=[FileOutput(path='src/App.tsx', content='no')]),
            user_id='another-user',
        ))
    assert denied.value.status_code == 404
    assert collection.inserted == []


def test_ai_proposal_is_review_only_until_accepted(monkeypatch):
    generation_id = ObjectId()
    project_id = ObjectId()
    collection = FakeCollection([{
        '_id': generation_id, 'user_id': 'owner-1', 'project_id': str(project_id),
        'project_name': 'Prototype', 'framework': 'react', 'files': [{'path': 'src/App.tsx', 'content': 'before'}],
        'folder_structure': ['src'], 'stats': {}, 'frame_ids': ['frame-1'],
    }])
    monkeypatch.setattr(code_generation, 'code_generations_collection', collection)
    figma_collection = FakeCollection([{
        '_id': project_id, 'user_id': 'owner-1', 'project_name': 'Prototype',
        'parsed': {'design_tokens': {
            'frames': [{'id': 'frame-1', 'name': 'Landing', 'type': 'FRAME', 'width': 1440, 'height': 900}],
            'components': [], 'colors': [], 'typography': [], 'layout': {},
        }},
    }])
    monkeypatch.setattr(code_generation, 'figma_projects_collection', figma_collection)
    captured = {}

    async def fake_optimize(**kwargs):
        captured.update(kwargs)
        return {
            'files': [{'path': 'src/App.tsx', 'content': 'after'}],
            'folder_structure': ['src'], 'stats': {},
        }

    monkeypatch.setattr(code_generation, 'optimize_generation', fake_optimize)
    from app.schemas.code_generation import OptimizeCodeRequest
    result = asyncio.run(code_generation.propose_code_changes(
        OptimizeCodeRequest(generation_id=str(generation_id), improvement_type='custom', prompt='Improve this file'),
        user_id='owner-1',
    ))

    assert result.files[0].content == 'after'
    assert 'Landing' in captured['custom_prompt']
    assert 'Improve this file' in captured['custom_prompt']
    assert len(collection.documents) == 1
    assert collection.inserted == []


def test_figma_tree_returns_bounded_hierarchy(monkeypatch):
    project_id = ObjectId()
    collection = FakeCollection([{
        '_id': project_id,
        'user_id': 'owner-1',
        'parsed': {'component_tree': {'children': [{
            'id': 'page:1', 'name': 'Page', 'type': 'CANVAS',
            'children': [{'id': 'frame:1', 'name': 'Hero', 'type': 'FRAME', 'children': []}],
        }]}}
    }])
    monkeypatch.setattr(figma, 'figma_projects', collection)

    result = asyncio.run(figma.get_project_layer_tree(str(project_id), user_id='owner-1'))

    assert result['layers'][0]['name'] == 'Page'
    assert result['layers'][0]['children'][0]['name'] == 'Hero'
    assert result['truncated'] is False
