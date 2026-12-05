# vonrag MCP integration

This repo includes a dedicated MCP stdio server that exposes a small, coherent RAG tool surface to IDE agents (e.g. VS Code Copilot).

## Configuration

The server is registered in `.vscode/mcp.json` as `vonrag`:

- Command: `pdm run python src/backend/mcp_server/rag_mcp_stdio_server.py`
- Working directory: `${workspaceFolder}`

After editing `.vscode/mcp.json`, reload VS Code (or restart the MCP servers) so the new server is discovered.

## Tools

`vonrag` exposes:

- `rag_list_collections` — discover available RAG collections/sources for a namespace
- `rag_get_status` — status counts for a namespace (mirrors `/admin/rag_status`)
- `rag_list_indexed` — list sessions for a namespace; use `collection=ka_sessions` or `collection=chat_history_sessions`
- `rag_get_item` — fetch a single session by `session_id`; use `collection=...` to disambiguate
- `search_knowledge_base` — semantic search over vector-store content for the namespace

## Namespace requirement

Tools accept an optional `namespace`. If omitted, the server will fall back to `VON_DEFAULT_NAMESPACE` from the repo-root `.env`.

It still fails closed if neither `namespace` nor `VON_DEFAULT_NAMESPACE` is set. This reduces accidental cross-namespace access during local development.

## Notes

- These tools reuse the authoritative internal handlers in `src/backend/integrations/internal_mcp/catalogue.py`, so provenance stamping and collection semantics stay consistent across internal and external tool surfaces.


## Index storage for service deployments

Set `VON_RAG_STORAGE_DIR` to an absolute, persistent directory writable by
the service account. Use the same setting for web processes and index workers
serving the same deployment. This directory holds the workflow capability
index and the other RAG namespaces. Give each deployment its own directory.

For example, a systemd service can use the following settings. The service
manager creates the private state directory for the configured service user.

```ini
[Service]
StateDirectory=von-apostrophe
StateDirectoryMode=0700
Environment=VON_RAG_STORAGE_DIR=/var/lib/von-apostrophe/rag_storage
```

Without the setting, existing installations continue to use
`./data/rag_storage`. When moving an existing installation, quiesce its index
writers and copy its existing index into the destination before switching.
Verify workflow discovery with a representative query after startup.
