# Attachment and vault integration — review handoff

This is a requirements handoff, not authorization to implement a service or modify the vault, Engine, bridge, model, prompts, or retrieval. The current prototype is disconnected and uses fictional evidence and vault entries.

## Local service and access

- Review an authenticated, loopback-only service, browser origin restrictions, explicit user consent, and defenses against requests from other local pages or processes. Define file permissions, approved vault root, traversal and symlink handling, and behavior for unreadable or changing files. Do not expose the vault through a general static server.
- Design a real document and image picker that returns stable, accurate source references without silently crawling or treating results as authority. Preserve actual paths and provenance, report incomplete searches, and distinguish a vault reference from a browser-selected file.
- Support reusing a vault image by reference without uploading or creating duplicate vault files. Define when and how the service reads the referenced bytes, handles modifications or deletion, and records the exact version used. Reference selection alone must not imply model access.

## Attachment and evidence lifecycle

- Define separate, observable states for attached locally, available to the backend, actually supplied, and processed by a compatible model. Report rejection, unsupported types, size limits, read errors, and cancellation honestly. No stage may be inferred merely from a filename or UI selection.
- Verify the installed model's capabilities before presenting image processing as available. Decide explicitly whether images are rejected, retained without processing, or handled by a separately approved vision component. Never claim a text-only model saw an image.
- Specify permitted file types, local storage and retention, malware-safe handling, size limits, and what happens when a file changes after selection. Record source metadata and precisely what bytes or extracted text were actually supplied, alongside request ID and timestamps. Do not invent a path that the browser did not provide.
- Preserve the distinction between documents searched, matched, selected, sent, and actually processed. Provide inspectable exact excerpts or other inputs, their source paths, lengths, and retrieval timing. Retrieved material is not automatically authoritative or representative of the whole vault.

## Conversation and request observability

- Define streaming event and cancellation contracts; preserve partial output on timeout or failure and never report a terminal success until confirmed. Report separate reasoning only when actually returned. Verify model settings and API semantics before any change.
- Record original messages, model and settings used, available timings and token counts, evidence snapshots, attachment states, errors, and the exact prior messages included as context. Saved conversation history alone is not model memory. Any change to the current bridge's context or retrieval behavior requires separate approval.
- Design atomic durable storage, concurrency, restart recovery, quotas, local permissions, retention, backup, and explicitly reviewed export/import. Exports must preserve provenance and original content without silent omissions, and clearly warn about sensitive material. Establish integrity checks appropriate to the eventual service.

The existing workshop handoff contains the wider request, streaming, evidence, and history requirements: [INTEGRATION-REQUIREMENTS.md](../thera-desk-workshop/INTEGRATION-REQUIREMENTS.md).
