# Thera's Desk — frontend prototype

A standalone, local-only conversation workspace. This is **mock mode**, not Thera: it does not contact Ollama, the bridge, or the vault. The fixed sample reply and fictional example path are labeled in the interface. Ollama availability is not checked. There is no model request, vault retrieval, or real timeout to report in this prototype.

## Open

Open `index.html` in a current desktop browser. If the browser does not permit IndexedDB for local files, serve only this folder on loopback instead:

```powershell
cd C:\Threshold\thera-desk
python -m http.server 8765 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8765/`. Stop the server with Ctrl+C. This is a static file server, not a bridge or Ollama integration.

Type a message and press Enter (Shift+Enter adds a line). The response is a fixed, simulated example; **Stop request** cancels the mock timer and records that it was stopped. Use **New conversation** and the history list to move between conversations. **Export history** downloads a JSON copy containing conversation titles, messages, roles, and timestamps.

History is saved in this browser's IndexedDB, scoped to the page's origin and browser profile. File URLs and the loopback server can have separate stores; changing port or browser profile also changes the store. Clearing browser data, private browsing, browser eviction, or a device failure can remove it. Export copies for safekeeping. The prototype does not delete or edit saved messages. If storage is unavailable, sending is disabled rather than pretending a conversation was saved. A page closed during the mock timer retains the already-saved user message but may have no corresponding response or stop record.

For the focused browser tests, from the repository root run `node --test thera-desk\desk.test.cjs` with the repository's existing Playwright dependency and Chromium installed.

## Integration requires review and authorization

- The existing `C:\Threshold\thera-bridge\ask_thera_repaired.py` is a command-line program, not a browser endpoint. It searches the vault and sends one question to Ollama; it prints an answer or error, and does not provide the retrieved paths as structured output. It does not accept a conversation history.
- A separately reviewed local integration would need to expose structured response text, exact retrieved relative paths and provenance, and explicit no-match, connection, timeout, cancellation, and other error outcomes without changing the model, prompts, or retrieval behavior. It must not infer authority from retrieved results or claim they represent the whole vault.
- A reviewed way to check actual Ollama availability and to cancel an in-flight request is needed. A browser cannot assume cross-origin access to local services; any local API, origin/CORS policy, access controls, or bridge changes require review. The prototype's content security policy deliberately prevents network connections.
- Decide explicitly how prior conversation messages, source evidence, incomplete requests, and exports are persisted and presented before connecting live data. The present browser history is mock-only, local to the origin, and not a backup.

No existing bridge, vault, Engine, or website files are modified by this prototype.
