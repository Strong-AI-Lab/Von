# Von

**A provenance-bearing research-team assistant and a platform for testing
agentic architectures.**

Von is an open-source project initiated by the Strong AI Lab at the University
of Auckland. Its near-term job is practical: to become a reliably useful
assistant for research teams, producing recurring scientific and administrative
work products, taking bounded authorised actions, preserving continuity, and
failing honestly when it cannot complete the job.

Von is also an experimental platform. We are testing whether explicit knowledge,
behavioural authority, workflows, memory, provenance, and evaluation make an
agent more reliable, adaptable, and inspectable than a fair simpler system using
the same models and tools. That is a hypothesis to measure, not an assumption
that justifies complexity.

The governing design rule is simple:

> Deliver the smallest dependable end-to-end capability that satisfies the
> user job. Add representation, workflow, memory, telemetry, evaluation, or
> formal machinery only when the capability or the evidence shows why it is
> needed.

[Start a local library](#personal-library-on-this-computer)

## What Von is — and is not

Von is not merely an ontology browser, and it is not an LLM hidden behind an
ever-growing collection of Python rules. It combines several kinds of machinery,
choosing the smallest adequate path for each capability:

| Need | Usual surface in Von |
| --- | --- |
| Interpretation, synthesis, planning, and recovery under ambiguity | Model judgement |
| Exact algorithms, validation, execution, persistence, and integrations | Code and bounded tools |
| Durable concepts, relations, prompts, policies, and provenance-bearing knowledge | Vontology and related knowledge stores |
| Reusable, inspectable, recoverable multi-step behaviour | Von Workflow Language (VWL) |
| Evolving objectives, referents, assumptions, observations, and outcome criteria | The conversation's shared situation |
| Raw documents, blobs, traces, events, caches, and transactional data | Fit-for-purpose stores linked by provenance where needed |
| Claims about success | Proportionate tests, telemetry, effect receipts, and canonical read-back |

Vontology is therefore first-class, but not all-consuming. It gives represented
knowledge and behaviour stable identities, explicit relationships, provenance,
and revision paths. It does not make every task ontological, and it does not make
an assertion true merely because the assertion has been represented.

## The reliability claim

An ontology is not a truth machine. It can contain incomplete, stale,
context-dependent, or false claims. A language model can ignore or misuse good
evidence. A tool can report success before the intended state exists. A workflow
can faithfully execute the wrong plan.

Accordingly, Von makes no general claim that combining language models with an
ontology or another represented layer eliminates errors, or that all
Von output is verified or calibrated.

What this architecture can provide is a better basis for inspection and
evaluation: identifiable sources, explicit uncertainty where it is available,
typed knowledge, bounded authority, observable actions, durable receipts,
recovery paths, and read-back from the system that owns the final state.

A defensible reliability claim must name its scope. For a specified task set,
release, model and tool profile, we should compare Von with the best fair simpler
baseline and report the evidence that matters: useful task completion, grounded
provenance, final world state, unnecessary human intervention, recovery from
mistakes, latency, and cost. Until such a comparison supports a bounded claim,
the architectural advantage remains a research question.

## What is in the repository now

The current repository already contains much of the substrate for that
architecture:

- a browser application centred on persistent, multi-turn conversations, with
  inspectable shared situations, uploads, tasks, tool progress, and workflow
  state;
- model support for local Ollama, configured OpenAI, and actor-scoped, opt-in
  Gemini, Meta Muse, and OpenRouter providers;
- an internal Model Context Protocol (MCP) gateway and capability catalogue spanning represented
  knowledge, retrieval, scholarly sources, web search, tasks, workflows, and
  configured external services;
- Vontology concept, relation, text, search, provenance, import, and export
  surfaces;
- graph-native VWL definitions compiled into executable workflows, including
  durable instances, schedules, event bindings, checkpoints, and recovery;
- a Workflow Studio and feature-gated expert interfaces for Vontology,
  annotation, import/export, and diagnostics;
- MongoDB-backed persistence, document/RAG and concept indexing, conversation
  continuity, traces, telemetry, and replay/evaluation support; and
- actor- and organisation-scoped authority mechanisms for private data,
  provider eligibility, and bounded effects.

This list describes implemented substrate, not universal availability or a
certification claim. A connector may need credentials; a model may need explicit
actor-scoped eligibility; a workflow may need a published live Vontology
definition; and a feature may be disabled in a particular deployment. Presence
in the repository is not proof that every path is ready in every environment.

Von remains research software under active development. Do not treat it as a
hardened multi-tenant service for adversarial deployment. The current security
profiles and known limitations are documented in
[`docs/engineering/security_considerations.md`](docs/engineering/security_considerations.md).

## Repository map

| Path | Role |
| --- | --- |
| [`src/backend/server`](src/backend/server) | Flask application, routes, health, and runtime assembly |
| [`src/backend/services`](src/backend/services) | Domain services and reusable capability support |
| [`src/backend/integrations/internal_mcp`](src/backend/integrations/internal_mcp) | Internal tool gateway, catalogue, and integration adapters |
| [`src/backend/workflows`](src/backend/workflows) | VWL loading, execution, durability, telemetry, and authoring support |
| [`src/frontend/web/von_interface`](src/frontend/web/von_interface) | Browser interface |
| [`tests`](tests) | Backend, frontend, launcher, replay, and integration tests |
| [`docs`](docs) | Current guidance, dated evidence, designs, and operational notes |

For claims about present behaviour, live user-visible results and world-state
read-back outrank prose. Current code and targeted tests outrank dated status
documents. [`docs/design_index.md`](docs/design_index.md) explains how the
documentation is classified and which sources govern which questions.

## Quick start

### Personal library on this computer

**Windows students** can [download Von](https://github.com/Strong-AI-Lab/Von/releases/latest)
without installing Git. Start Docker Desktop with Linux containers, extract the
**Von-x64.zip** file (arm64 for Arm), then double-click **Start Von.cmd**.
Follow the [first-use guide](packaging/library/START.md) for other platforms,
hardware requirements and how to stop. Data stays in your local library.
Joining a lab and contributing to its shared knowledge are separate actions.

#### Build from Git instead

Use Git and Docker Engine 28 or newer with Compose v2 and BuildKit.
Docker Desktop on macOS should use Linux containers. Older engines can
[expose localhost ports on the local network](https://docs.docker.com/engine/network/port-publishing/).
Start with a trusted checkout. The first build downloads the runtime and locked Python
dependencies. Allow several GB of free space. MongoDB 8 needs a supported
CPU, including AVX on x86-64. No host MongoDB, Python, model or OAuth account
is needed for this path.

```sh
git clone https://github.com/Strong-AI-Lab/Von.git
cd Von
./local
```

In Windows PowerShell use `.\local.cmd` instead of `./local`. The download
and Git paths share the same volume on the same Docker engine.

Choose a passphrase of 12 to 256 characters at the terminal and keep it
in a password manager. Open [your local library](http://127.0.0.1:5172/local/login)
and sign in. Try **Save privately** with a DOI or citation. Leave Crossref
off for a local save. Choose **Add PDF** to attach a paper. To check that
your data persists, run `./local stop`, then `./local`, sign in again and
download the same PDF. Check health with `./local status`.

On first start or upgrade, the local launcher installs a small catalogue
for paper representation, concept search and entity lookup. It ranks words
in workflow descriptions locally without downloading an embedding model.
You can find workflows even with the background workers off. Running one
may still require a configured model or access to particular tools.

This starts one private workspace for one owner. It creates an authenticated
single-member MongoDB replica set, the owner identity and the file types for
uploads in a dedicated Docker volume. The database stays inside the container.
Only the web port is published on IPv4 loopback. Use the printed URL exactly.
Each restart invalidates old browser sessions. Session keys are generated
locally.

- Use a trusted personal computer with disk encryption. Docker administrators
  can read this volume. Keep other local services and containers trusted.
  Do not forward the port or expose it through a proxy.
- The launcher ignores the checkout's `.env`. It leaves existing databases
  alone. Chat inference, OCR services, background workers and shared
  organisation connections are outside this quick start. Optional Crossref
  lookup sends the DOI to Crossref.
- If setup is interrupted, rerun `./local`. Check for a busy port, disk
  space and Docker health first. An incomplete or mismatched storage pair
  needs inspection. Preserve the volume and avoid destructive reset commands.
- Before upgrading, stop the service and back up the entire
  `von-local_local-data` volume securely, including its keys and owner
  hash. All checkouts under the same Docker daemon use this named workspace.
  Use `./local rebuild` after changing revisions. For rollback restore the
  matching stopped volume backup and revision together. There is no
  passphrase recovery service or automatic migration to shared storage.

### Developer or managed installation

The remaining instructions cover separate host services.

### Requirements

- Git
- Python 3.11 or newer
- Node.js and npm; the current locked frontend dependencies require Node
  20.19+, 22.13+, or 24+
- MongoDB, either local or Atlas
- Bash on macOS/Linux, or PowerShell on Windows
- a usable language-model route, such as local Ollama or an enabled hosted
  provider
- Tesseract is optional for core Von, but required for image and scanned-PDF
  OCR. The setup scripts detect and validate it without installing system
  software unless you explicitly request that effect.

### macOS or Linux

```bash
git clone https://github.com/Strong-AI-Lab/Von.git
cd Von
cp .env.template .env
./setup_all.sh
```

If setup reports `OCR STATUS: UNAVAILABLE`, run exactly this command from the
repository as your ordinary user (do not prefix the whole command with
`sudo`):

```bash
./setup_all.sh --install-system-deps
```

On apt-based Linux, the installer uses passwordless `sudo` only for the
`apt-get` package operations when available; otherwise it installs the same
distro packages under the current user's local prefix. On macOS it uses
Homebrew. `--with-ocr` is also available when you want OCR to be mandatory but
do not authorise package installation; `--install-system-deps` implies that
strict check.

### Windows PowerShell

```powershell
git clone https://github.com/Strong-AI-Lab/Von.git
Set-Location Von
Copy-Item .env.template .env
.\setup_all.ps1
```

If setup reports `OCR STATUS: UNAVAILABLE`, run exactly:

```powershell
.\setup_all.ps1 -InstallSystemDeps
```

`-InstallSystemDeps` is the only setup option that authorises the Windows
installer to invoke `winget`; it also makes working OCR mandatory.

### Configure data and models

The copied `.env` starts with a local MongoDB configuration:

```dotenv
MONGO_URI=mongodb://localhost:27017/
VON_DB_NAME=von_db
```

Run MongoDB locally, or replace `MONGO_URI` with an Atlas connection string.
Remote database failures do not silently fall back to a possibly stale local
database unless that fallback is explicitly enabled.

For local models, install and run Ollama and configure `OLLAMA_HOSTS_LIST`. For
hosted providers, set the applicable credential, such as `OPENAI_API_KEY`,
`GEMINI_API_KEY`, or `META_API_KEY`, then select an eligible provider and model
in Von's settings. Meta Muse supports the fixed model `muse-spark-1.3`; managed
hosts may supply its key through `META_API_KEY_FILE`.
You may also configure `OPENAI_API_BACKUP_KEY` or `GEMINI_API_BACKUP_KEY` (or
their `*_FILE` forms). Von uses a backup once only after the primary credential
is rejected for authentication, quota, or rate limiting, and marks the model
footer with `backup key` when it succeeds. It does not switch provider or model.
Never commit `.env`.

### Prepare Google sign-in

Use the Google OAuth settings in [`.env.template`](.env.template) and a strong
private `FLASK_SECRET_KEY`. Register the same callback in Google and in
`GOOGLE_OAUTH_REDIRECT_URI`. Match the browser origin exactly, including the
port. For example, the default macOS launcher uses
`http://localhost:5001/von/api/auth/google/callback`. For a hosted site use
HTTPS and `GOOGLE_OAUTH_STRICT_STARTUP=1`.

If the home page says Google sign-in needs setup, check
`GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`. For their
`_FILE` alternatives, use nonempty UTF-8 files readable by the server
account. Restart Von after changing settings and choose **Retry status check**.
The home page checks whether both values are available. Verify the credentials
and callback by completing sign-in with an authorised account.

Follow the [explicit login binding instructions](docs/engineering/access_control_and_namespaces.md#operator-migration-and-recovery).
A contact address alone grants no access.

### Enable file uploads on a new store

For chat attachments, configure a durable blob store. For a single local server,
set `VON_BLOB_STORE_BACKEND=local` and set `VON_BLOB_STORE_LOCAL_ROOT` to a
persistent directory private to the server account. Back up the files with
the database.

As the site operator, check the selected database, then preview the shared
type definitions needed by the upload service.

```sh
pdm run python -m src.backend.utilities.provision_file_uploads
```

If the preview lists missing definitions, review them and repeat the command
with `--apply --approved`. The command creates the computer file copy type
under the existing information store type or under Thing. It can create Thing
on an empty store. It stops on incompatible definitions and leaves existing
concepts in place. After an interruption, rerun the preview to see what remains.
Check for `"ready": true`. This confirms only the type definitions. To verify
storage, attach a small PDF to a private conversation. Sign out and sign in
again, then reopen the conversation and compare the downloaded bytes with
the original.

### Run Von

Before starting Von, make sure the configured MongoDB service and the selected
local model service, if any, are running.

On macOS or Linux:

```bash
./run.sh start
./run.sh status
```

On Windows PowerShell:

```powershell
.\run.ps1 start
.\run.ps1 status
```

The launcher reports the effective browser address. Its default is
`http://localhost:5001` on macOS and `http://localhost:5000` elsewhere. Stop Von
with `./run.sh stop` or `.\run.ps1 stop`, as appropriate.

For the complete environment matrix, hosted deployment settings, feature flags,
and database recovery options, see
[`docs/engineering/environment_minimums.md`](docs/engineering/environment_minimums.md).

## Engineering and research documentation

- [`AGENTS.md`](AGENTS.md) contains the repository's governing product,
  architecture, authority, and evidence invariants.
- [`docs/design_index.md`](docs/design_index.md) routes current manuals, dated
  implementation records, proposals, and historical material.
- [The VWL manual](docs/engineering/von_workflow_language_manual.md) defines the
  represented workflow language and its runtime interfaces.
- [Agent evaluation and research uptake](docs/engineering/agent_evaluation_and_research_uptake.md)
  defines the evidence expected for behavioural and architectural claims.
- [The operational engineering guide](docs/engineering/operational_engineering_guide.md)
  covers day-to-day development and validation.

## Contributing

Contributions are welcome. Please read [`CONTRIBUTING.md`](CONTRIBUTING.md) and
the governing [`AGENTS.md`](AGENTS.md) before changing behaviour. In particular:

- begin with the user job and the simplest adequate path;
- preserve provenance and distinguish represented evidence from truth;
- do not hide durable task-specific semantic policy in incidental code;
- validate the affected real path at a level proportionate to the claim; and
- preserve unrelated work and never commit secrets or runtime data.

## Licence and acknowledgements

See [`LICENSE`](LICENSE) for the repository's licence terms.

Von was initiated by the Strong AI Lab at the University of Auckland and is
developed with contributions from researchers and engineers working on useful,
inspectable, and increasingly dependable AI assistance.

### Optional research chat

With the general tool gateway disabled, a site operator can enable the
limited research profile using `VON_RESEARCH_CHAT_ENABLE=1`. It is off
by default. It requires an authenticated account, a fresh sign-in for the
library and an owned, unshared conversation. In personal context the tools
save or retrieve a reference and prepare a citation for explicit review.
In organisation context the profile only looks up received knowledge
within the current membership. The selected model may receive the results
of the tools it uses. Enabling this profile does not start replication.
