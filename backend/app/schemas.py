from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=320)
    password: str = Field(min_length=12, max_length=256)


class LoginRequest(BaseModel):
    email: str
    password: str


class AccountConnectRequest(BaseModel):
    label: str = Field(min_length=1, max_length=128)
    base_url: str = ""
    credentials: dict[str, str]


class AccountSummary(BaseModel):
    id: str
    integration: str
    label: str
    base_url: str
    external_identity: str
    status: str


class BuildRequest(BaseModel):
    job_name: str = Field(min_length=1, max_length=512)
    conversation_id: str | None = None


class ApprovalDecision(BaseModel):
    approved: bool
    confirmation_text: str = Field(default="", max_length=1000)


class PermissionUpdate(BaseModel):
    operation: str
    auto_approve: bool


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=12000)
    conversation_id: str | None = None
