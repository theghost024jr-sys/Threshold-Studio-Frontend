# Thera's Desk — workshop simulation

A separate, local frontend prototype. **Everything about the request, response, evidence, and relationships is simulated.** It does not contact Thera, Ollama, the bridge, or the vault. The supplied artwork is loaded from the earlier spatial study; the existing studies and prototypes are unchanged.

## Open and demonstrate

Open `index.html` in a current desktop browser. If the browser disallows IndexedDB on file URLs, serve the repository root on loopback so the referenced artwork is available:

```powershell
cd C:\Threshold
python -m http.server 8765 --bind 127.0.0.1
```

Open `http://127.0.0.1:8765/thera-desk-workshop/`. Stop with Ctrl+C. This is a static file server, not a backend; do not expose it on a network interface.

1. Select **Use Fib Flower example**, then **Send**.
2. Observe the bracelet during simulated retrieval, the fictional source on the tabletop, the pendant during simulated processing, and the browser-measured timer. Select those objects or their text equivalents to inspect their state.
3. The sample answer appears in chunks. No model or vault is contacted; the thinking bubble correctly says reasoning is unavailable. The fictional source does not establish anything about Fib Flowers.
4. Open the tree to inspect the explicitly recorded fictional relationship and its supporting fictional excerpt. Its indicator reflects that mock record, not growth of knowledge. The artwork's original lights remain illustrative.
5. After the terminal event is saved, the mug reports that the **local mock outcome** was saved. Open it for saved messages and context distinctions. **Conversations** reopens history or exports it; **Request details** and the three monitors expose the recorded simulation and unavailable measurements.

The outcome selector demonstrates completion, accelerated timeout, unavailable connection, and no matching mock evidence. **Stop request** also works in the pendant bubble. **Retry with selected outcome** starts a new request linked to the prior one; it does not overwrite the original. A pending composer draft must be cleared manually before retrying or switching conversations.

## Screenshots

- [Active simulated request](previews/active.png)
- [Completed simulated request](previews/completed.png)
- [Failed simulated request](previews/failed.png)

## What the simulation records

Questions, simulated lifecycle stages, fictional retrieval records, answer chunks, and terminal outcomes are appended to a dedicated browser IndexedDB store. Each event is saved before its contents are presented. A terminal outcome is described as saved only after its transaction completes. Closing a page during processing leaves previously saved events intact and reports an interrupted request, not completion.

The fictional source `MOCK\workshop-example.md` asserts “Mock notebook is located in Mock workshop.” Its explicitly recorded mock relationship is shown only when its claim matches that exact mock excerpt. It is not a real vault path, a Fib Flower claim, or an authority ruling. The search counts are invented demonstration values; the elapsed and retrieval durations measure only the browser simulation. Model load, evaluation and generation timings, token counts, CPU/GPU information, reasoning, and actual context are unavailable. The simulated 180-second timeout is accelerated and does not mean 180 seconds passed.

Browser history is scoped to the origin and browser profile, not to the existing prototype. File URLs and different loopback ports may use separate stores. Clearing browser data, private browsing, eviction, or device failure can remove it; export JSON copies for safekeeping. This prototype does not import history and is not a backup.

The object controls have labeled text equivalents, work with a keyboard, and do not require animation. Long messages use document scrolling instead of a fixed-height chat pane. The graphical tree is a static artwork with a count of explicitly recorded mock relationships; its detailed structure is a text inspection, not a visualization of the vault.

## Validation and backend

Run `node --test thera-desk-workshop\desk.test.cjs` from the repository root using the existing Playwright dependency and Chromium.

See [INTEGRATION-REQUIREMENTS.md](INTEGRATION-REQUIREMENTS.md) for a separate backend review handoff. No integration is implemented or authorized here.
