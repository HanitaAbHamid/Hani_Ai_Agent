import { useCallback, useEffect, useState } from "react";
import {
  Activity, ArrowDownLeft, ArrowRight, Bot, Check, CheckCircle2, ChevronDown,
  CircleHelp, Cloud, Command, ExternalLink, Github, Image as ImageIcon, KeyRound, Layers3,
  LoaderCircle, LockKeyhole, LogOut, MessageCircle, Plus, RefreshCw, Send,
  Server, Shield, ShieldAlert, Sparkles, Terminal, Trash2, Video, Workflow, X,
} from "lucide-react";

const API = "/api";
const navItems = [
  { id: "agent", label: "Agent workspace", icon: Bot },
  { id: "portfolio", label: "Portfolio post", icon: Workflow },
  { id: "integrations", label: "Integrations", icon: Layers3 },
  { id: "approvals", label: "Approvals", icon: Shield },
  { id: "activity", label: "Activity log", icon: Activity },
];
const integrationInfo = {
  github: { name: "GitHub", icon: Github, color: "github", description: "Repositories, source control, and code pushes", fields: ["Personal access token"] },
  jenkins: { name: "Jenkins", icon: Workflow, color: "jenkins", description: "Builds and delivery pipelines", fields: ["Server URL", "Username", "API token"] },
  azure: { name: "Microsoft Azure", icon: Cloud, color: "azure", description: "App Service discovery and zip deployments", fields: ["Tenant ID", "Client ID", "Client secret", "Subscription ID"] },
};
const names = { pending_approval: "Approval needed", queued: "Queued", succeeded: "Succeeded", failed: "Failed", rejected: "Rejected", running: "Running" };
const toolLabels = {
  create_project: "Create project", write_project_file: "Write file", write_project_files: "Write files",
  read_project_file: "Read file", list_project_files: "List files", delete_project_file: "Delete file",
  list_account_resources: "Discover resources",
  github_create_repository: "Create GitHub repository", github_push_project: "Push to GitHub",
  azure_deploy_project: "Deploy to Azure App Service", ship_project: "Ship to GitHub & Azure",
  jenkins_trigger_build: "Trigger Jenkins build",
  generate_image: "Generate image", generate_video: "Generate video",
};
const operationLabels = {
  "jenkins.build": "JENKINS", "github.create_repo": "GITHUB", "github.push": "GITHUB",
  "azure.deploy": "AZURE", "devops.ship": "DEVOPS PIPELINE",
};
const operationDescriptions = {
  "jenkins.build": "Hani will trigger this build and verify Jenkins accepted it into the queue.",
  "github.create_repo": "Hani will create this repository with an initial commit and link it to the project.",
  "github.push": "Hani will commit all project files and push them to this GitHub repository.",
  "azure.deploy": "Hani will zip the project files and deploy them to this Azure App Service web app.",
  "devops.ship": "Hani will create the repository if needed, push all files in one commit, deploy to Azure App Service, and continue automatically after you approve.",
};
const taskTitles = (task) => {
  if (task.operation === "jenkins.build") return `Jenkins build · ${task.input?.job_name || ""}`;
  if (task.operation === "github.create_repo") return `Create GitHub repo · ${task.input?.name || ""}`;
  if (task.operation === "github.push") return `Push to GitHub · ${task.input?.repository || ""}`;
  if (task.operation === "azure.deploy") return `Deploy to Azure · ${task.input?.app_name || ""}`;
  if (task.operation === "devops.ship") return `Ship project · ${task.input?.project || ""}`;
  return task.operation;
};
const chatSuggestions = [
  "Build a coffee shop landing page, push it to GitHub, and deploy to Azure",
  "Build a weather dashboard and ship it to GitHub",
  "Create an image of a neon robot walking through rain",
];

async function request(path, { token, ...options } = {}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || `Request failed (${response.status})`);
  return data;
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("hani-token") || "");
  const [user, setUser] = useState(null);
  const [page, setPage] = useState("agent");
  const [mode, setMode] = useState("chat");
  const [accounts, setAccounts] = useState([]);
  const [available, setAvailable] = useState([]);
  const [approvals, setApprovals] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [events, setEvents] = useState([]);
  const [autonomous, setAutonomous] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [connecting, setConnecting] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversationId, setConversationId] = useState("");
  const [chatInput, setChatInput] = useState("");
  const [selectedAccount, setSelectedAccount] = useState("");
  const [selectedJob, setSelectedJob] = useState("");
  const [resources, setResources] = useState([]);
  const [busyAction, setBusyAction] = useState(false);
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [loginBusy, setLoginBusy] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(false);

  const loadData = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [me, integrationData, approvalData, taskData, auditData, permissionData] = await Promise.all([
        request("/auth/me", { token }),
        request("/integrations", { token }),
        request("/approvals", { token }),
        request("/tasks", { token }),
        request("/audit", { token }),
        request("/permissions", { token }),
      ]);
      setUser(me);
      setAccounts(integrationData.accounts);
      setAvailable(integrationData.available);
      setApprovals(approvalData.approvals);
      setTasks(taskData.tasks);
      setEvents(auditData.events);
      setAutonomous(Boolean(permissionData.autonomous));
    } catch (err) {
      if (err.message.includes("token") || err.message.includes("Authentication")) logout();
      else setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => {
    if (!token) request("/auth/config").then((config) => setRegistrationEnabled(config.registration_enabled)).catch(() => setRegistrationEnabled(false));
  }, [token]);

  function logout() {
    localStorage.removeItem("hani-token");
    setToken("");
    setUser(null);
    setMessages([]);
    setConversationId("");
    setAutonomous(false);
  }

  async function signIn(event, registering = false) {
    event.preventDefault();
    setError("");
    setLoginBusy(true);
    try {
      const data = await request(registering ? "/auth/register" : "/auth/login", { method: "POST", body: JSON.stringify(loginForm) });
      localStorage.setItem("hani-token", data.access_token);
      setToken(data.access_token);
    } catch (err) { setError(err.message); }
    finally { setLoginBusy(false); }
  }

  async function connect(slug, form, account) {
    setError("");
    setBusyAction(true);
    try {
      const body = {
        label: form.label || account?.label || "",
        base_url: form.baseUrl || "",
        credentials: form.credentials,
      };
      if (account) {
        await request(`/integrations/accounts/${account.id}/credentials`, { token, method: "PUT", body: JSON.stringify(body) });
      } else {
        await request(`/integrations/${slug}/accounts`, { token, method: "POST", body: JSON.stringify(body) });
      }
      setConnecting("");
      const integrationName = available.find((item) => item.slug === slug)?.name || slug;
      setNotice(account ? `${integrationName} credentials rotated and verified.` : `${integrationName} account connected and verified.`);
      await loadData();
    } catch (err) { setError(err.message); }
    finally { setBusyAction(false); }
  }

  async function disconnect(account) {
    if (!window.confirm(`Revoke access to "${account.label}"? Hani will delete its stored credential and retain an audit record.`)) return;
    try {
      await request(`/integrations/accounts/${account.id}`, { token, method: "DELETE" });
      setNotice("Account revoked.");
      await loadData();
    } catch (err) { setError(err.message); }
  }

  async function discover(account) {
    setError("");
    setSelectedAccount(account.id);
    setSelectedJob("");
    setResources([]);
    setBusyAction(true);
    try {
      const data = await request(`/integrations/accounts/${account.id}/resources`, { token });
      setResources(data.resources);
    } catch (err) { setError(err.message); }
    finally { setBusyAction(false); }
  }

  async function runBuild(account, job) {
    setError("");
    setBusyAction(true);
    try {
      const data = await request(`/integrations/accounts/${account.id}/jenkins/build`, {
        token, method: "POST", body: JSON.stringify({ job_name: job }),
      });
      setNotice(data.status === "pending_approval" ? "Build request sent to approvals." : `Jenkins build ${data.status}.`);
      await loadData();
      setPage(data.status === "pending_approval" ? "approvals" : "activity");
    } catch (err) { setError(err.message); }
    finally { setBusyAction(false); }
  }

  async function decide(approval, approved) {
    let confirmation_text = "";
    if (approved) {
      const expected = approval.confirmation_required || "";
      confirmation_text = window.prompt(`Type the exact confirmation to continue:\n${expected}`) || "";
      if (!confirmation_text) return;
    }
    try {
      const data = await request(`/approvals/${approval.id}/decision`, {
        token, method: "POST", body: JSON.stringify({ approved, confirmation_text }),
      });
      setNotice(approved
        ? (data.status === "failed" ? `Action failed: ${data.result?.error || "Unknown error"}` : `Action ${data.status}.`)
        : "Operation rejected.");
      await loadData();
    } catch (err) { setError(err.message); }
  }

  async function updateAutonomy(value) {
    setError("");
    try {
      await request("/permissions/autonomy", {
        token, method: "PUT",
        body: JSON.stringify({ enabled: value }),
      });
      setAutonomous(value);
      setNotice(value
        ? "Autonomous mode on: Hani can create repositories, push, deploy, and trigger builds without asking."
        : "Autonomous mode off: write operations will wait for your approval.");
      await loadData();
    } catch (err) { setError(err.message); }
  }

  async function sendChat(event) {
    event.preventDefault();
    const text = chatInput.trim();
    if (!text || busyAction) return;
    setChatInput("");
    setMessages((old) => [...old, { role: "user", content: text }, { role: "assistant", content: "" }]);
    setBusyAction(true);
    try {
      const data = await request("/chat", {
        token, method: "POST",
        body: JSON.stringify({ message: text, conversation_id: conversationId || null }),
      });
      setConversationId(data.conversation_id);
      setMessages((old) => [...old.slice(0, -1), {
        role: "assistant",
        content: data.answer,
        toolEvents: data.tool_events || [],
        artifacts: data.artifacts || [],
      }]);
    } catch (err) {
      setMessages((old) => [...old.slice(0, -1), { role: "error", content: err.message }]);
    } finally { setBusyAction(false); }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
  }

  if (!token || !user) {
    return <Login form={loginForm} setForm={setLoginForm} onSubmit={signIn} busy={loginBusy} error={error} registrationEnabled={registrationEnabled} />;
  }

  const activeAccount = accounts.find((item) => item.id === selectedAccount);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Command size={19} /></div><span>hani<span className="brand-ai">.ai</span></span><span className="brand-version">AGENT</span></div>
        <div className="workspace-switcher"><div className="workspace-avatar">H</div><div className="workspace-copy"><strong>Hani workspace</strong><span>Personal environment</span></div><ChevronDown size={15} /></div>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${page === id ? "active" : ""}`} onClick={() => setPage(id)}>
              <Icon size={17} /><span>{label}</span>
              {id === "approvals" && approvals.length > 0 && <span className="nav-count">{approvals.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-divider" />
        <div className="nav-label">CONNECTED</div>
        <div className="connected-list">
          {available.map((integration) => {
            const info = integrationInfo[integration.slug] || { name: integration.name, icon: Cloud, color: "other" };
            const Icon = info.icon;
            const connected = accounts.some((account) => account.integration === integration.slug && account.status === "connected");
            return <button key={integration.slug} className="connected-item" onClick={() => setPage("integrations")}><span className={`mini-icon ${info.color}`}><Icon size={13} /></span><span>{info.name}</span><i className={connected ? "dot online" : "dot"} /></button>;
          })}
          {!available.length && <div className="sidebar-empty">Loading accounts…</div>}
        </div>
        <div className="sidebar-bottom">
          <div className="secure-note"><LockKeyhole size={15} /><span>Credentials encrypted<br />and isolated per account</span></div>
          <button className="profile-button" onClick={logout}><div className="profile-avatar">{user.email[0].toUpperCase()}</div><div className="profile-copy"><strong>{user.email}</strong><span>{user.role === "admin" ? "Workspace admin" : "Member"}</span></div><LogOut size={15} /></button>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-separator">/</span><strong>{navItems.find((item) => item.id === page)?.label || "Workspace"}</strong></div>
          <div className="topbar-right"><span className="system-status"><i className="dot online" /> Hani workspace</span><button className="icon-button" title="Refresh" onClick={loadData}><RefreshCw size={16} className={loading ? "spin" : ""} /></button><div className="top-avatar">{user.email[0].toUpperCase()}</div></div>
        </header>
        <div className="content">
          {(error || notice) && <div className={`toast ${error ? "toast-error" : "toast-success"}`}><span>{error || notice}</span><button onClick={() => { setError(""); setNotice(""); }}><X size={15} /></button></div>}
          {page === "agent" && <AgentPage
            mode={mode} switchMode={switchMode} accounts={accounts} activeAccount={activeAccount}
            selectedAccount={selectedAccount} setSelectedAccount={setSelectedAccount}
            resources={resources} discover={discover} selectedJob={selectedJob} setSelectedJob={setSelectedJob}
            runBuild={runBuild} tasks={tasks} approvals={approvals}
            messages={messages} chatInput={chatInput}
            setChatInput={setChatInput} sendChat={sendChat} busy={busyAction} setPage={setPage}
            token={token} autonomous={autonomous} setAutonomous={updateAutonomy}
          />}
          {page === "portfolio" && <PortfolioPostPage />}
          {page === "integrations" &&           <IntegrationsPage
            accounts={accounts} available={available} onConnect={(integration) => setConnecting({ slug: integration.slug, integration })}
            onDisconnect={disconnect} onRotate={(account) => setConnecting({
              slug: account.integration,
              account,
              integration: available.find((item) => item.slug === account.integration),
            })}
          />}
          {page === "approvals" && <ApprovalsPage approvals={approvals} decide={decide} />}
          {page === "activity" && <ActivityPage tasks={tasks} events={events} />}
        </div>
      </main>
      {connecting && <ConnectModal slug={connecting.slug} integration={connecting.integration} account={connecting.account} onClose={() => setConnecting("")} onConnect={connect} busy={busyAction} />}
    </div>
  );
}

function Login({ form, setForm, onSubmit, busy, error, registrationEnabled }) {
  const [registering, setRegistering] = useState(false);
  return <div className="login-shell"><div className="login-card">
    <div className="brand login-brand"><div className="brand-mark"><Command size={19} /></div><span>hani<span className="brand-ai">.ai</span></span></div>
    <span className="eyebrow">YOUR INFRASTRUCTURE, IN ONE PLACE</span><h1>{registering ? "Create your account." : "Welcome back."}</h1>
    <p>{registering ? "Create a secure Hani workspace account." : "Sign in to your secure Hani workspace."}</p>
    {error && <div className="inline-error">{error}</div>}
    <form className="login-form" onSubmit={(event) => onSubmit(event, registering)}>
      <label>Email address<input autoComplete="username" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@company.com" /></label>
      <label>Password<input autoComplete="current-password" type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Enter your password" /></label>
      <button className="primary-button full-width" disabled={busy}>{busy ? <LoaderCircle className="spin" size={16} /> : registering ? "Create account" : "Sign in"}{!busy && <ArrowRight size={16} />}</button>
    </form>
    {registrationEnabled && <button className="auth-switch" onClick={() => setRegistering(!registering)}>{registering ? "Already have an account? Sign in" : "New to Hani? Create an account"}</button>}
    <div className="login-security"><LockKeyhole size={14} /> Credentials are encrypted and never shared with the AI model.</div>
  </div><div className="login-orbit orbit-one" /><div className="login-orbit orbit-two" /></div>;
}

function AgentPage(props) {
  const {
    mode, switchMode, accounts, activeAccount, selectedAccount, setSelectedAccount, resources,
    discover, selectedJob, setSelectedJob, runBuild, tasks, approvals,
    messages, chatInput, setChatInput, sendChat, busy, setPage,
    token, autonomous, setAutonomous,
  } = props;
  return <div className="agent-layout">
    <section className="agent-primary">
      <div className="page-heading"><div><span className="eyebrow">HANI AGENT</span><h1>What should we build today?</h1><p>Ask Hani to build an app, ship it to GitHub, deploy to Azure, or create media.</p></div><div className="mode-switch"><button className={mode === "chat" ? "selected" : ""} onClick={() => switchMode("chat")}><MessageCircle size={15} /> Agent chat <span className="primary-tag">PRIMARY</span></button><button className={mode === "agent" ? "selected" : ""} onClick={() => switchMode("agent")}><Bot size={15} /> Jenkins actions</button></div></div>
      {mode === "chat" ? <ChatPanel messages={messages} chatInput={chatInput} setChatInput={setChatInput} sendChat={sendChat} busy={busy} token={token} autonomous={autonomous} setAutonomous={setAutonomous} setPage={setPage} /> :
        <div className="agent-workflow">
          <div className="composer-card">
            <div className="composer-top"><div className="agent-badge"><Bot size={16} /></div><span>Agent mode</span><span className="composer-secure"><Shield size={13} /> Policy protected</span></div>
            <div className="composer-prompt">Choose an authorized account and task. Hani verifies each operation against the provider response.</div>
            <div className="operation-form">
              <label className="field-label">JENKINS ACCOUNT</label>
              <div className="select-wrap"><Server size={15} /><select value={selectedAccount} onChange={(e) => setSelectedAccount(e.target.value)}><option value="">Select connected Jenkins account</option>{accounts.filter((a) => a.integration === "jenkins" && a.status === "connected").map((a) => <option key={a.id} value={a.id}>{a.label} · {a.external_identity}</option>)}</select><ChevronDown size={15} /></div>
              <div className="operation-buttons">
                <button className="secondary-button" disabled={!selectedAccount || busy} onClick={() => discover(accounts.find((a) => a.id === selectedAccount))}><RefreshCw size={15} className={busy ? "spin" : ""} /> Inspect jobs</button>
                {resources.length > 0 && <span className="resource-count">{resources.length} live jobs</span>}
              </div>
              {resources.length > 0 && <div className="jobs-panel">
                <label className="field-label">SELECT A BUILD</label>
                {resources.map((job) => <button key={job.name} className={`job-row ${selectedJob === job.name ? "job-selected" : ""}`} onClick={() => setSelectedJob(job.name)}><span className={`build-indicator ${job.color?.includes("blue") ? "build-good" : job.color?.includes("red") ? "build-bad" : ""}`} /><span className="job-name">{job.name}</span><span className="job-status">{job.color || "unknown"}</span>{selectedJob === job.name && <Check size={15} />}</button>)}
              </div>}
              {selectedJob && activeAccount && <div className="selected-job-action"><div className="selection-summary"><Workflow size={15} /><span>Build <strong>{selectedJob}</strong> on {activeAccount.label}</span></div><button className="primary-button" disabled={busy} onClick={() => runBuild(activeAccount, selectedJob)}><Terminal size={15} /> Request build <ArrowRight size={15} /></button></div>}
            </div>
          </div>
          <div className="quick-prompts"><span className="field-label">GET STARTED</span><div className="prompt-chips"><button onClick={() => setPage("integrations")}><Plus size={14} /> Connect an integration</button><button onClick={() => setPage("approvals")}><Shield size={14} /> Review pending approvals{approvals.length > 0 && <span className="chip-count">{approvals.length}</span>}</button><button onClick={() => setPage("activity")}><Activity size={14} /> Check recent activity</button></div></div>
          <div className="policy-card"><div className="policy-icon"><ShieldAlert size={17} /></div><div className="policy-copy"><strong>Approval policy</strong><span>{autonomous ? "Autonomous mode is on: writes run without asking and are still audited." : "Repo creation, pushes, deploys, and Jenkins builds require your approval."}</span></div><label className="toggle"><input type="checkbox" checked={autonomous} onChange={(e) => setAutonomous(e.target.checked)} /><span /></label></div>
          <div className="disclaimer"><LockKeyhole size={13} /> Your credentials stay encrypted on this server and are never sent to the language model.</div>
        </div>}
    </section>
    <aside className="agent-aside">
      <div className="aside-card"><div className="aside-heading"><div><span className="eyebrow">OVERVIEW</span><h3>Workspace status</h3></div><span className="status-pill"><i className="dot online" /> Ready</span></div>
        <div className="metric-row"><span>Connected accounts</span><strong>{accounts.filter((account) => account.status === "connected").length}</strong></div><div className="metric-row"><span>Awaiting approval</span><strong className={approvals.length ? "metric-warn" : ""}>{approvals.length}</strong></div><div className="metric-row"><span>Recent tasks</span><strong>{tasks.length}</strong></div>
        <button className="aside-link" onClick={() => setPage("integrations")}>Manage integrations <ArrowRight size={14} /></button>
      </div>
      <div className="aside-card recent-card"><div className="aside-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h3>Latest tasks</h3></div><button className="text-link" onClick={() => setPage("activity")}>View all</button></div>
        {tasks.slice(0, 4).length ? tasks.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} compact />) : <EmptyState icon={Activity} text="Your agent activity will show up here." />}
      </div>
      <div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><div><strong>Built for safe automation</strong><p>Every action is scoped to your account, permission-checked, and recorded.</p></div></div>
    </aside>
  </div>;
}

function PortfolioPostPage() {
  return <div className="portfolio-post-page">
    <div className="linkedin-post-shell">
      <section className="post-workflow" aria-label="Kubernetes monitoring workflow">
        <svg className="workflow-lines" viewBox="0 0 760 430" role="img" aria-label="n8n workflow diagram">
          <defs>
            <marker id="workflowArrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 Z" fill="#aab5c7" />
            </marker>
          </defs>
          <g fill="#fff" stroke="#b8c1cf" strokeWidth="1.2">
            <rect x="62" y="92" width="92" height="54" rx="8" />
            <rect x="62" y="174" width="92" height="54" rx="8" />
            <rect x="202" y="92" width="92" height="54" rx="8" />
            <rect x="202" y="174" width="92" height="54" rx="8" />
            <rect x="202" y="256" width="92" height="54" rx="8" />
            <rect x="342" y="92" width="92" height="54" rx="8" />
            <rect x="342" y="174" width="92" height="54" rx="8" />
            <rect x="342" y="256" width="92" height="54" rx="8" />
            <rect x="482" y="174" width="92" height="54" rx="8" />
            <rect x="482" y="256" width="92" height="54" rx="8" />
            <rect x="622" y="92" width="92" height="54" rx="8" />
            <rect x="622" y="174" width="92" height="54" rx="8" />
            <rect x="622" y="256" width="92" height="54" rx="8" />
          </g>
          <g fill="none" stroke="#aab5c7" strokeWidth="1.2" markerEnd="url(#workflowArrow)">
            <path d="M154 119 H202" /><path d="M154 201 H202" />
            <path d="M294 119 H342" /><path d="M294 201 H342" /><path d="M294 283 H342" />
            <path d="M434 119 H482 C466 140 466 174 482 201" />
            <path d="M434 201 H482" /><path d="M434 283 H482" />
            <path d="M574 201 H622" /><path d="M574 283 H622" />
          </g>
          <g fill="#4a5568" fontFamily="DM Sans, sans-serif" fontSize="10" textAnchor="middle">
            <text x="108" y="115">Schedule</text><text x="108" y="132">Trigger</text>
            <text x="108" y="197">Get Kubernetes</text><text x="108" y="214">Resources</text>
            <text x="248" y="115">Check</text><text x="248" y="132">Pod Health</text>
            <text x="248" y="197">Analyze Metrics</text><text x="248" y="214">with Ollama</text>
            <text x="248" y="279">Detect Issues</text><text x="248" y="296">and Incidents</text>
            <text x="388" y="115">Prepare</text><text x="388" y="132">Incident Data</text>
            <text x="388" y="197">Local AI</text><text x="388" y="214">Analysis</text>
            <text x="388" y="279">Create</text><text x="388" y="296">Incident</text>
            <text x="528" y="197">Prepare</text><text x="528" y="214">Email Alert</text>
            <text x="528" y="279">Send</text><text x="528" y="296">Notification</text>
            <text x="668" y="115">Update</text><text x="668" y="132">Dashboard</text>
            <text x="668" y="197">Email</text><text x="668" y="214">Incident Report</text>
            <text x="668" y="279">Resolve</text><text x="668" y="296">Duplicate Alert</text>
          </g>
          <g fill="#e98c64">
            <circle cx="62" cy="119" r="4" /><circle cx="202" cy="119" r="4" /><circle cx="342" cy="119" r="4" />
            <circle cx="482" cy="201" r="4" /><circle cx="622" cy="201" r="4" />
          </g>
        </svg>
      </section>

      <article className="linkedin-post-card">
        <header className="linkedin-post-header">
          <div className="linkedin-avatar">ZL</div>
          <div className="linkedin-author">
            <strong>Zaid Lazim <span className="verified-dot">✓</span> <span className="linkedin-follow">· Follow</span></strong>
            <span>Senior Operation Management</span>
            <span>3d · <GlobeIcon /></span>
          </div>
          <button className="linkedin-more" aria-label="More options">•••</button>
          <button className="linkedin-close" aria-label="Close">×</button>
        </header>

        <div className="linkedin-post-copy">
          <h1>Automating Kubernetes Monitoring with Local AI</h1>
          <p>I’ve been experimenting with n8n and Ollama in my homelab to automate monitoring for Kubernetes infrastructure.</p>
          <p>The workflow checks pod health, detects issues, uses my locally hosted Ollama to analyse incidents, and sends email alerts. I’ve also added incident tracking to minimise duplicate alerts.</p>
          <p>What I particularly like about this setup is that the AI analysis runs locally without relying on external AI APIs. A good learning experience in integrating automation and local AI into infrastructure operations.</p>
          <div className="linkedin-hashtags">#Kubernetes #DevOps #n8n #Ollama #LocalAI #Homelab #Automation</div>
        </div>

        <footer className="linkedin-post-footer">
          <div className="linkedin-reactions"><span className="reaction-bubble">👍</span><span>7</span><span className="reaction-comments">3 comments</span></div>
          <div className="linkedin-actions">
            <button><span>♧</span> Like</button>
            <button><MessageCircle size={17} /> Comment</button>
            <button><span>↗</span> Repost</button>
            <button><Send size={17} /> Send</button>
          </div>
        </footer>
      </article>
    </div>
  </div>;
}

function GlobeIcon() {
  return <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.2" /><path d="M2 8h12M8 2c2 2 2 10 0 12M8 2c-2 2-2 10 0 12" fill="none" stroke="currentColor" strokeWidth="1" /></svg>;
}

function ChatPanel({ messages, chatInput, setChatInput, sendChat, busy, token, autonomous, setAutonomous, setPage }) {
  return <div className="chat-card">
    <div className="chat-toolbar">
      <div className="chat-toolbar-copy">
        <div className="agent-badge"><Sparkles size={15} /></div>
        <div>
          <strong>Autonomous AI agent</strong>
          <span>{autonomous ? "Can create repos, push, deploy, and trigger builds without asking." : "Publishes, deploys, and builds wait for your approval."}</span>
        </div>
      </div>
      <div className="chat-autonomy"><span>Autonomous mode</span><label className="toggle"><input type="checkbox" checked={autonomous} onChange={(e) => setAutonomous(e.target.checked)} /><span /></label></div>
    </div>
    <div className="chat-history">
      {!messages.length && <div className="chat-welcome">
        <div className="welcome-icon"><Sparkles size={20} /></div>
        <h2>Build, ship, and create with Hani.</h2>
        <p>One instruction is enough: ask Hani to build a complete app, push it to GitHub, and deploy to Azure App Service in a single delivery pipeline. You can also trigger Jenkins or generate images and videos.</p>
        <div className="prompt-chips chat-suggestions">{chatSuggestions.map((suggestion) => <button key={suggestion} onClick={() => setChatInput(suggestion)}><Plus size={13} /> {suggestion}</button>)}</div>
        <span>Connect GitHub or Azure under Integrations to let Hani publish and deploy.</span>
      </div>}
      {messages.map((message, index) => <div key={index} className={`chat-message ${message.role}`}>
        <div className="message-avatar">{message.role === "user" ? "Y" : <Bot size={15} />}</div>
        <div className="message-body">
          <span>{message.role === "user" ? "You" : message.role === "error" ? "Not sent" : "Hani"}</span>
          <p>{message.content || (busy ? "Working…" : "")}</p>
          {message.toolEvents?.length > 0 && <ToolEvents events={message.toolEvents} setPage={setPage} />}
          {message.artifacts?.length > 0 && <div className="chat-artifacts">{message.artifacts.map((artifact) => <ArtifactMedia key={artifact.artifact_id} artifact={artifact} token={token} />)}</div>}
        </div>
      </div>)}
    </div>
    <form className="chat-input" onSubmit={sendChat}><textarea value={chatInput} onChange={(e) => setChatInput(e.target.value)} placeholder="Ask Hani to build an app, push to GitHub, deploy to Azure, or create an image or video…" rows="1" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(e); } }} /><button className="send-button" type="submit" disabled={busy || !chatInput.trim()}>{busy ? <LoaderCircle size={17} className="spin" /> : <Send size={16} />}</button></form>
    <div className="chat-footer"><span><LockKeyhole size={12} /> Credentials stay encrypted and are never sent to the model.</span><span>Enter to send · Shift+Enter for new line</span></div>
  </div>;
}

function ToolEvents({ events, setPage }) {
  return <div className="tool-events">{events.map((event, index) => {
    const result = event.result || {};
    const pending = result.status === "pending_approval";
    const failed = ["error", "failed", "rejected"].includes(result.status);
    const details = result.details || {};
    const link = details.commit_url || details.html_url || details.url || details.queue_url;
    return <div key={index} className={`tool-event ${failed ? "tool-failed" : pending ? "tool-pending" : "tool-ok"}`}>
      <div className="tool-event-top">
        {failed ? <X size={12} /> : pending ? <ShieldAlert size={12} /> : <Check size={12} />}
        <strong>{toolLabels[event.name] || event.name}</strong>
        <span>{pending ? "Approval needed" : failed ? "Failed" : "Done"}</span>
      </div>
      {result.error && <p className="tool-error">{result.error}</p>}
      {pending && result.confirmation_required && <code>{result.confirmation_required}</code>}
      {pending && <button className="tool-approval-link" onClick={() => setPage("approvals")}>Review approval <ArrowRight size={12} /></button>}
      {!pending && link && <a href={link} target="_blank" rel="noreferrer">{details.commit_url ? "View commit" : details.queue_url ? "View Jenkins queue" : details.url ? "Open deployment" : "Open repository"} <ExternalLink size={11} /></a>}
    </div>;
  })}</div>;
}

function ArtifactMedia({ artifact, token }) {
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState("");
  useEffect(() => {
    let objectUrl = "";
    let cancelled = false;
    fetch(`${API}/artifacts/${artifact.artifact_id}`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Media request failed (${response.status})`);
        const blob = await response.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((err) => { if (!cancelled) setFailed(err.message); });
    return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [artifact.artifact_id, token]);
  return <figure className="artifact-card">
    {failed ? <div className="artifact-error">{failed}</div> : !url ? <div className="artifact-loading"><LoaderCircle size={16} className="spin" /> Loading {artifact.kind}…</div> :
      artifact.kind === "video" ? <video src={url} controls playsInline /> : <img src={url} alt={artifact.prompt || artifact.filename} />}
    <figcaption><span>{artifact.kind === "video" ? <Video size={12} /> : <ImageIcon size={12} />} {artifact.filename}</span>{artifact.prompt && <small>{artifact.prompt}</small>}</figcaption>
  </figure>;
}

function IntegrationsPage({ accounts, available, onConnect, onDisconnect, onRotate }) {
  const connected = (slug) => accounts.filter((account) => account.integration === slug);
  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">CONNECTIONS</span><h1>Integrations</h1><p>Connect the tools Hani can access. Each account is isolated and verified live.</p></div><div className="connected-total"><span>{accounts.filter((account) => account.status === "connected").length}</span> connected</div></div>
    <div className="integration-grid">{available.map((integration) => {
      const info = integrationInfo[integration.slug] || { name: integration.name, icon: Cloud, color: "other" };
      const Icon = info.icon;
      const rows = connected(integration.slug);
      const activeCount = rows.filter((account) => account.status === "connected").length;
      return <section key={integration.slug} className={`integration-card ${!integration.available ? "unavailable" : ""}`}>
        <div className="integration-top"><div className={`integration-icon ${info.color}`}><Icon size={20} /></div><span className={`integration-status ${activeCount ? "is-connected" : ""}`}><i className="dot" />{activeCount ? `${activeCount} connected` : integration.available ? "Not connected" : "Coming later"}</span></div>
        <h3>{info.name}</h3><p>{integration.description || info.description || "Provider connector"}</p>
        {rows.map((account) => <div key={account.id} className="account-row"><span className={`dot ${account.status === "connected" ? "online" : ""}`} /><div className="account-row-copy"><strong>{account.label}{account.status === "revoked" ? " · revoked" : ""}</strong><span>{account.external_identity}</span></div>{account.status === "connected" && <button title="Rotate credentials" className="tiny-button" onClick={() => onRotate(account)}><KeyRound size={14} /></button>}{account.status === "connected" && <button title="Revoke account" className="tiny-button danger-icon" onClick={() => onDisconnect(account)}><Trash2 size={14} /></button>}</div>)}
        <div className="integration-footer">{integration.available && integration.connection_fields?.length ? <button className="secondary-button small" onClick={() => onConnect(integration)}><Plus size={14} /> Connect account</button> : <button className="secondary-button small" disabled><LockKeyhole size={13} /> Not yet available</button>}</div>
      </section>;
    })}</div>
    <div className="integration-note"><Shield size={16} /><div><strong>Least privilege by design</strong><span>Use provider tokens scoped to only the resources and actions you need. Revoke access anytime.</span></div></div>
  </div>;
}

function ApprovalsPage({ approvals, decide }) {
  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">HUMAN IN THE LOOP</span><h1>Approvals</h1><p>Review each change before Hani executes it.</p></div><span className="approval-total">{approvals.length} pending</span></div>
    {approvals.length ? <div className="approval-list">{approvals.map((approval) => <article className="approval-card" key={approval.id}><div className="approval-icon"><ShieldAlert size={19} /></div><div className="approval-content"><div className="approval-title-row"><div><span className="eyebrow">CONTROLLED WRITE · {operationLabels[approval.operation] || "ACTION"}</span><h3>{approval.summary || approval.operation}</h3></div><span className="pending-tag">Pending</span></div><p>Account <strong>{approval.account}</strong> · Requested {new Date(approval.created_at).toLocaleString()}</p><div className="approval-detail"><Terminal size={14} /><span>{operationDescriptions[approval.operation] || "Hani will execute and verify this action against the provider."}</span></div><code>{approval.confirmation_required}</code><div className="approval-actions"><button className="secondary-button small" onClick={() => decide(approval, false)}><X size={14} /> Reject</button><button className="primary-button small" onClick={() => decide(approval, true)}><Check size={14} /> Approve and run</button></div></div></article>)}</div> : <div className="empty-panel"><div className="empty-icon"><CheckCircle2 size={23} /></div><h3>All caught up</h3><p>There are no actions waiting for your approval.</p></div>}
  </div>;
}

function ActivityPage({ tasks, events }) {
  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">AUDIT TRAIL</span><h1>Activity</h1><p>Verified operations and account events from your workspace.</p></div><span className="approval-total">{events.length} events</span></div>
    <div className="activity-panel">{tasks.length ? <>{tasks.map((task) => <TaskRow key={task.id} task={task} />)}</> : <EmptyState icon={Activity} text="No agent tasks yet. Start by connecting an integration." />}</div>
    <div className="audit-subheading"><div><span className="eyebrow">ACCOUNT & POLICY EVENTS</span><h2>Recent events</h2></div></div>
    <div className="activity-panel event-panel">{events.length ? events.map((event) => <div className="event-row" key={event.id}><div className={`event-icon ${event.status === "failed" ? "event-failed" : ""}`}><Activity size={14} /></div><div className="event-copy"><strong>{event.operation}</strong><span>{new Date(event.created_at).toLocaleString()}</span></div><StatusBadge status={event.status} /></div>) : <EmptyState icon={Activity} text="Audit events will appear as you use Hani." />}</div>
  </div>;
}

function TaskRow({ task, compact = false }) {
  const link = task.result?.commit_url || task.result?.html_url || task.result?.url || task.result?.queue_url;
  return <div className={`task-row ${compact ? "compact" : ""}`}><div className={`task-icon task-${task.status}`}><Workflow size={15} /></div><div className="task-copy"><strong>{taskTitles(task)}</strong><span>{new Date(task.created_at).toLocaleString()}</span>{!compact && task.result?.error && <span className="task-error">{task.result.error}</span>}{!compact && link && <a className="queue-link" href={link} target="_blank" rel="noreferrer">View result <ArrowDownLeft size={12} /></a>}</div><StatusBadge status={task.status} /></div>;
}

function StatusBadge({ status }) { return <span className={`status-badge status-${status}`}>{names[status] || status}</span>; }

function EmptyState({ icon: Icon, text }) { return <div className="small-empty"><Icon size={17} /><span>{text}</span></div>; }

function ConnectModal({ slug, integration, account, onClose, onConnect, busy }) {
  const info = integrationInfo[slug] || { name: integration?.name || slug, icon: Cloud, color: "other" };
  const [form, setForm] = useState({
    label: account?.label || "",
    baseUrl: account?.base_url || "",
    credentials: Object.fromEntries((integration?.connection_fields || []).map((field) => [field.name, ""])),
  });
  const submit = (event) => { event.preventDefault(); onConnect(slug, form, account); };
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="connect-modal">
    <button className="modal-close" onClick={onClose}><X size={17} /></button><div className={`integration-icon ${info.color}`}><info.icon size={21} /></div>
    <span className="eyebrow">{account ? "CREDENTIAL ROTATION" : "NEW CONNECTION"}</span><h2>{account ? `Rotate ${info.name} credentials` : `Connect ${info.name}`}</h2><p>Hani verifies access with the real provider before saving credentials.</p>
    <form className="connect-form" onSubmit={submit}>
      {!account && <label>Connection name<input required maxLength="128" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={`${info.name} account`} /></label>}
      {integration?.base_url_label && !account && <label>{integration.base_url_label}<input required type="url" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://server.example.com" /></label>}
      {(integration?.connection_fields || []).map((field) => <label key={field.name}>{field.label}<input required type={field.secret ? "password" : "text"} autoComplete={field.secret ? "new-password" : "off"} value={form.credentials[field.name] || ""} onChange={(e) => setForm({ ...form, credentials: { ...form.credentials, [field.name]: e.target.value } })} />{slug === "github" && field.name === "token" && <span className="field-help">Use a fine-grained token with repository Contents and Administration read/write access so Hani can create repos and push code.</span>}{slug === "azure" && field.name === "client_id" && <span className="field-help">Create an Entra app registration and give its service principal Contributor access on the target resource group.</span>}{slug === "azure" && field.name === "client_secret" && <span className="field-help">Used only server-side to request Azure Resource Manager tokens; it is encrypted at rest.</span>}</label>)}
      <div className="modal-security"><LockKeyhole size={14} /> Secret is encrypted at rest. It is not returned to your browser or AI model.</div>
      <div className="modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="primary-button" disabled={busy}>{busy ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />} Verify & connect</button></div>
    </form>
  </div></div>;
}

export default App;
