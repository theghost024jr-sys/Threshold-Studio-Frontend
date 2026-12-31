# Thera's Desk — attachment simulation

This is a separate, local frontend prototype. **All responses, evidence, retrieval, reasoning status, and request outcomes are simulated.** No model, Ollama, bridge, or vault is contacted. The fictional response does not claim to explain Fib Flowers.

## Open

Open `index.html` in a current desktop browser. If IndexedDB is unavailable on a file URL, serve only this prototype on loopback:

```powershell
python -m http.server 8765 --bind 127.0.0.1 --directory C:\Threshold\thera-desk-attachments
```

Open `http://127.0.0.1:8765/`. Stop the server with Ctrl+C. This is an unauthenticated static server, not a backend; do not bind it to a network interface or serve the vault. The supplied artwork is copied into this prototype so the rest of the repository need not be served.

## Try it

- Type or paste text, or choose **Use Fib Flower example**. Enter sends; Shift+Enter adds a line.
- Select files, paste a screenshot into the message, or drop files onto the desk. PNG, JPEG, GIF, and WebP files can be previewed; other selected files can be saved and downloaded. Directory drops are not supported. An attachment can be sent without text.
- **Mock vault picker** filters two fictional examples. It does not search the vault, access a file, or supply its content. Selecting a real local file is different from selecting a vault reference: browsers do not provide the original full filesystem path here.
- Send to see a simulated lifecycle, timer, fictional evidence, and streamed mock answer. The outcome selector and stop control demonstrate failures and cancellation without contacting a model. Response copy uses the browser clipboard and may require permission.
- Open **Conversations** to revisit saved mock exchanges or export them. Open an attachment to inspect its local preview or download the original bytes. A retry records a new linked request and reuses its saved file references. Unsaved drafts must be cleared manually before switching conversations or retrying.

All attachments are marked **local only, backend not connected, model not processed**. Image understanding is not established; neither an attachment nor a mock reference was sent to or examined by Thera. Displayed history is not model memory. The evidence and relationships shown are fictional, not vault authority.

## Storage and privacy

Submitted messages, timestamps, mock events, file metadata, and selected file bytes are stored in this prototype's own IndexedDB database in the current browser profile and origin. This copies selected files into browser storage, including files originally selected from the vault; it does not create reusable vault references. Unsent drafts live only in memory. The browser may warn before leaving with a draft, but the warning does not save it.

History from the other prototypes is separate and is not imported. File URLs and different loopback ports may also have separate stores. Clearing browser data, private browsing, storage eviction, or device failure can remove history. Browser storage is not an encrypted archive or a backup.

**Export history + files** downloads all saved conversations and associated files in one JSON document, with file bytes encoded as base64. It can be large and contain sensitive material; protect it like the originals. Base64 is not encryption. The export checks that referenced files exist and match their recorded size, but does not detect same-size changes. Export fails visibly instead of knowingly omitting a missing or size-mismatched file. There is no import.

## Tests and future integration

From `C:\Threshold`, using the existing Playwright dependency and Chromium:

```powershell
node --test thera-desk-attachments\desk.test.cjs thera-desk-attachments\attachments.test.cjs
```

See [INTEGRATION-REQUIREMENTS.md](INTEGRATION-REQUIREMENTS.md) for a separate review handoff. No backend integration is implemented or authorized here.
