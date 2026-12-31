# Thera's Desk — mock conversation and observation prototype

This is a separate frontend simulation, not an integration with Thera. It makes no network requests and does not search the vault, contact Ollama, or invoke the bridge. The supplied artwork is loaded from the earlier spatial study. Existing prototypes and studies are unchanged.

## Open and demonstrate

Open `index.html` in a current desktop browser. If IndexedDB is unavailable for file URLs, serve the repository root on loopback so the referenced artwork remains accessible:

```powershell
cd C:\Threshold
python -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/thera-desk-observatory/`; stop the server with Ctrl+C. This only serves static files. Do not expose it on a network interface.

1. Select **Use Fib Flower example**, then **Send**.
2. Observe the browser-measured timer, fictional retrieval and loading stages, and mock answer appearing in chunks.
3. Expand **Processing details**; no reasoning transcript is manufactured. Open **Inspect mock evidence** to see the exact fictional excerpt and path. **Request details** shows the simulated activity and unavailable model metrics.
4. Open **Conversations** to revisit the exchange or export its event history. Only the current question and fictional excerpt are described as hypothetical inputs; no messages were actually sent to any model.

The **Simulated outcome** selector also demonstrates an accelerated timeout after partial text, a connection error, and no matching mock evidence. **Stop request** cancels the simulation and preserves any chunks already saved. The simulated timeout references a hypothetical 180-second limit; it does not claim that 180 seconds actually passed.

The source path, excerpt, retrieval counts, model label, and response are invented demonstration data. They are labeled as such and say nothing about Fib Flowers or the real vault. Retrieval duration and total elapsed time are measured for the simulation in this browser. Model loading, prompt processing, generation timings, and token counts are explicitly unavailable because Ollama has not returned them. The real model's availability, settings, and support for reasoning output have not been checked.

## Local history and limitations

The mock prototype uses its own IndexedDB database, separate from the earlier prototype. It records questions, stage changes, fictional evidence, response chunks, and terminal outcomes as append-only events with timestamps. The visible answer is reconstructed from saved chunks. If storage is unavailable, sending is disabled; if a write fails, an error is shown. If a page closes mid-request, saved events remain and the request is displayed as interrupted rather than completed.

Storage is scoped to the browser profile and origin: file URLs, different loopback ports, and other profiles can have different stores. Browser clearing, eviction, private browsing, or device failure can remove history. Export a JSON copy for safekeeping. This prototype does not import history and is not a backup. Simulated conversations do not establish model memory.

Run focused browser tests from the repository root with the existing Playwright dependency and Chromium: `node --test thera-desk-observatory\desk.test.cjs`.

Backend integration requirements are documented separately in [INTEGRATION-REQUIREMENTS.md](INTEGRATION-REQUIREMENTS.md). No backend work is authorized or implemented here.
