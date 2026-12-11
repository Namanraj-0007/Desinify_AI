from pydantic import BaseModel, Field, field_validator
from typing import List


class CreateProjectRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator('name')
    @classmethod
    def trim_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError('Project name cannot be empty')
        return value


class ProjectResponse(BaseModel):
    id: str
    name: str
    created_at: str


class ProjectsListResponse(BaseModel):
    projects: List[ProjectResponse]

