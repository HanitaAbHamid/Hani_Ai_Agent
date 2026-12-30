# Hani AI Agent

### An AI-powered platform for secure, controlled, and auditable DevOps operations.

Hani AI Agent is a multi-platform agent foundation designed to connect AI-assisted technical guidance with controlled infrastructure and DevOps operations.

It provides two working modes:

- **Chat Mode:** Provides technical guidance and assistance through an optional OpenAI-compatible model provider.
- **Agent Mode:** Enables authorized, auditable operations against connected platforms, with explicit approval controls for sensitive actions.

Agent Mode is the primary operational workspace. All controlled writes require explicit approval unless the user has specifically pre-approved that operation.

The platform follows a security-first approach, prioritizing credential protection, least-privilege access, operation authorization, and auditability.

---

## Key Features

| Feature | Description |
|---|---|
| AI Chat | Optional OpenAI-compatible model integration for technical guidance. |
| GitHub Integration | Secure authentication and repository discovery. |
| Jenkins Integration | Connection verification, job discovery, and controlled build triggering. |
| Approval Management | Explicit approval workflows for controlled operations. |
| Credential Encryption | AES-GCM encryption for stored provider credentials. |
| Audit Logging | Records account operations, approvals, policy changes, and task outcomes. |
| Integration Architecture | Extensible Python adapter architecture for additional platforms. |
| Access Control | User-scoped accounts, authorization checks, and operation policies. |

## Architecture Overview

Hani separates the user interface, API, integration adapters, and data persistence to provide a modular foundation for future integrations.

**Current architecture:**

- Frontend: User interface for Chat and Agent modes.
- Backend: Python API and operation orchestration.
- Database: PostgreSQL for accounts, tasks, approvals, and audit records.
- Integration Layer: Provider-specific Python adapters.
- Security Layer: Credential encryption, authorization, and approval policies.
- AI Layer: Optional OpenAI-compatible model provider.

**Current operational flow:**

1. User connects an external platform.
2. Hani verifies the supplied credentials.
3. Credentials are encrypted and stored server-side.
4. Agent discovers available resources.
5. User requests an operation.
6. Hani evaluates authorization and approval requirements.
7. The approved operation is executed.
8. The result is recorded in the audit history.

---

## Technology Stack

- **Backend:** Python
- **Frontend:** Web application
- **Database:** PostgreSQL
- **Containerization:** Docker and Docker Compose
- **AI Integration:** OpenAI-compatible API
- **Authentication:** JWT
- **Credential Security:** AES-GCM encryption
- **Integrations:** GitHub API and Jenkins API
- **Extensibility:** Python entry-point plugin architecture

---

## Getting Started

### Prerequisites

- Docker Desktop
- Docker Compose
- Python (for generating secure environment secrets)
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/HanitaAbHamid/Hani_Ai_Agent.git
cd Hani_Ai_Agent
```

### 2. Configure Environment Variables

Copy the example environment configuration:

```powershell
Copy-Item .env.example .env
```

Generate unique application secrets using PowerShell:

```powershell
python -c "import secrets,base64; print('JWT_SECRET='+secrets.token_urlsafe(48)); print('CREDENTIAL_ENCRYPTION_KEY='+base64.urlsafe_b64encode(secrets.token_bytes(32)).decode().rstrip('=')); print('POSTGRES_PASSWORD='+secrets.token_urlsafe(32))"
```

Add the generated values to your `.env` file.

Configure the initial administrator account:

```env
BOOTSTRAP_EMAIL=your-email@example.com
BOOTSTRAP_PASSWORD=your-unique-password
```

The bootstrap password must contain at least 12 characters.

**Important:** Never commit your `.env` file or expose application secrets in your GitHub repository.

### 3. Configure Jenkins Access

Set `INTEGRATION_ALLOWED_HOSTS` to the exact Jenkins hostname that Hani is authorized to contact.

For example:

```env
INTEGRATION_ALLOWED_HOSTS=jenkins.example.com
```

Jenkins connections require HTTPS and must match an explicitly permitted hostname.

GitHub connections use the fixed `api.github.com` endpoint.

### Optional AI Chat Provider

Chat requires an OpenAI-compatible provider. For local Docker Compose, configure `AI_PROVIDER_BASE_URL`, `AI_PROVIDER_API_KEY`, and `AI_MODEL` in `.env`. For the AKS deployment, configure the corresponding `HANI_AI_PROVIDER_BASE_URL`, `HANI_AI_PROVIDER_API_KEY`, and `HANI_AI_MODEL` GitHub Actions secrets in repository settings; do not commit API keys.

For Google Gemini, use this OpenAI-compatible configuration:

```text
AI_PROVIDER_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai/
AI_MODEL=gemini-3.5-flash-lite
```

Use a Gemini API key for `AI_PROVIDER_API_KEY`. The AKS deployment workflow applies updated GitHub secrets on its next successful deployment.

### 4. Start the Application

Build and launch the application using Docker Compose:

```powershell
docker compose up --build
```

Docker Compose builds the required services and starts the application.

### 5. Access Hani AI Agent

Open the application in your browser using the local address configured by Docker Compose.

Sign in using your bootstrap administrator credentials.

New users can register through the sign-in page. Registered accounts receive regular user permissions, not administrator privileges.

Registration is enabled by default for local development.

Before making the application publicly accessible, configure appropriate rate limiting and abuse protection. Disable open registration when required:

```env
ALLOW_REGISTRATION=false
```

---

## Implemented Integrations

### GitHub

**Status: Implemented**

- Personal Access Token authentication.
- Token verification against GitHub.
- Repository discovery for the authenticated account.
- Server-side credential handling.

### Jenkins

**Status: Implemented**

- HTTPS connection verification.
- Credential validation.
- Jenkins job discovery.
- Controlled build triggering.
- Queue-item verification against the same Jenkins origin.
- Approval-gated build execution.

Jenkins build triggering requires explicit approval by default.

Users may specifically pre-approve the `jenkins.build` operation. Approval decisions are recorded in the audit history.

---

## Security and Governance

Security is a core design consideration of Hani AI Agent.

### Credential Protection

- Provider credentials are encrypted using AES-GCM.
- Credentials are stored server-side.
- Raw tokens and passwords are never returned through API responses.
- Provider credentials are never included in AI model requests.
- Credential rotation requires provider re-verification.
- Revoking a connection deletes its encrypted secret while retaining relevant audit history.

### Authorization and Approval

- Operations are scoped to authenticated users and their connected accounts.
- Controlled writes are subject to operation policies.
- Approval decisions are recorded.
- Pre-approval applies only to explicitly authorized operations.
- Provider requests use configured timeouts.
- Jenkins redirects are disabled.

### Operational Safety

The current implementation does not expose:

- Arbitrary shell execution.
- Infrastructure destruction.
- Resource deletion.
- IAM permission changes.
- Unrestricted operating-system commands.

These restrictions help prevent the agent from performing high-impact operations without an explicitly designed and tested authorization workflow.

---

## Current Development Status

Hani AI Agent is an evolving platform. Its current implementation focuses on establishing a secure integration foundation before expanding into broader DevOps automation.

### Implemented

- [x] Chat Mode with optional AI provider.
- [x] Agent Mode foundation.
- [x] GitHub authentication and repository discovery.
- [x] Jenkins authentication and job discovery.
- [x] Controlled Jenkins build execution.
- [x] Approval management.
- [x] Credential encryption.
- [x] Account and task audit records.
- [x] Docker Compose local deployment.
- [x] Extensible integration adapter architecture.

### Planned Integrations

| Platform | Integration Status |
|---|---|
| AWS | Planned |
| Microsoft Azure | Planned |
| Google Cloud | Planned |
| GitLab | Planned |
| Bitbucket | Planned |
| GitHub Actions | Planned |
| Azure DevOps | Planned |
| Docker | Planned |
| Kubernetes | Planned |
| Helm | Planned |
| Terraform / OpenTofu | Planned |
| Ansible | Planned |
| Prometheus / Grafana | Planned |
| Datadog / CloudWatch | Planned |
| PostgreSQL / MySQL / Redis | Planned |

These integrations are not currently available. Their interfaces are intentionally unavailable rather than simulated.

### Future Development Direction

The longer-term objective is to support coordinated DevOps workflows across multiple platforms.

An example of a future workflow:

**GitHub → Jenkins → Docker → Kubernetes → Deployment Monitoring**

This would allow Hani to coordinate deployment activities across connected services while maintaining account-level authorization, approval controls, and audit records.

Cross-platform workflow orchestration is not yet implemented.

---

## Extending the Integration Framework

Hani uses a modular Python integration architecture.

The integration contract is defined in:

```text
backend/app/integrations/base.py
```

New integrations can be developed as separately installable Python packages.

Each adapter must implement:

- `slug`
- `name`
- `verify(client, base_url, credentials)`
- `discover(client, base_url, credentials)`

Register the adapter factory using the Python entry-point group:

```text
hani.integrations
```

Provider-specific actions must:

1. Execute server-side.
2. Validate account ownership.
3. Enforce tool allowlists.
4. Apply operation risk policies.
5. Enforce request timeouts.
6. Sanitize returned results.
7. Record relevant audit information.
8. Never expose credential material.

### MCP Integration

The architecture may also be extended to support Model Context Protocol (MCP) servers.

An MCP bridge is not currently included.

Future MCP integration must retain Hani's account-scoping, per-tool authorization, approval requirements, credential protection, and audit controls.

---

## Production Deployment Considerations

The current configuration is intended as a development starter, not a production-ready deployment.

Before production use, implement the following:

- TLS termination through a trusted reverse proxy.
- Network isolation for the API and database.
- Managed secret storage or KMS.
- Strong authentication, including MFA or SSO.
- Appropriate user and administrator RBAC.
- Login and approval rate limiting.
- Secure account recovery.
- Network egress restrictions.
- Centralized and protected audit retention.
- Monitoring and alerting.
- Encrypted database backups.
- Tested disaster recovery procedures.
- Reviewed Alembic database migrations.

The current application creates declared PostgreSQL tables at startup. Production deployment should replace this bootstrap approach with reviewed database migrations.

**Encryption key management:** The `CREDENTIAL_ENCRYPTION_KEY` is required to decrypt stored provider credentials. Losing this key makes existing encrypted credentials unusable. Key rotation requires a controlled process to decrypt and re-encrypt stored credentials.

---

## Project Philosophy

Hani AI Agent is built around three principles:

**1. Security First**

AI agents should not receive unrestricted access to infrastructure or external platforms.

**2. Human-Controlled Automation**

Users should retain control over sensitive operations through explicit authorization and approval workflows.

**3. Transparency and Accountability**

Every supported operation should have a verifiable outcome and an appropriate audit record.

The objective is to build an extensible AI agent that can assist with real-world technical operations without compromising security or operational control.

---

## Author

**Hani AI Agent**

Designed and developed by Hanita Ab Hamid.

GitHub: [HanitaAbHamid](https://github.com/HanitaAbHamid)

Repository: [Hani_Ai_Agent](https://github.com/HanitaAbHamid/Hani_Ai_Agent)

Live Demo: https://hani-gppk4q-jp.japaneast.cloudapp.azure.com/

*An ongoing exploration of AI agents, DevOps automation, secure integrations, and human-controlled infrastructure operations.*
