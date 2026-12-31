# Backend integration requirements — separate review

This document is a handoff, not permission to implement or connect a backend. The workshop prototype is disconnected and its content security policy blocks network access.

## Local access and existing bridge

- Define an authenticated, loopback-only service, browser origin/CORS policy, and explicit vault-access consent. Review protection against unauthorized local pages and processes.
- The repaired bridge is a command-line program. It searches for matches and prints an answer or error; it does not provide a browser API, structured source records, streaming conversation history, or cancellation.
- Preserve the current model, system prompt, retrieval behavior, and single-question context unless changes are separately authorized. In particular, streaming and any reasoning configuration require review and testing against the installed Ollama and model.

## Events, streaming, and timing

- Define request IDs and observable events for submitted, retrieving, preparing, processing, streaming, completed, persisting, and saved. Report only stages actually instrumented; a timer alone cannot establish internal model activity.
- Define answer deltas, any separately returned reasoning, final statistics, errors, and end-of-stream. Verify field semantics and units; unavailable reasoning, CPU/GPU details, token counts, or durations must remain unavailable.
- Define cancellation, retries and their linkage, timeouts, unavailable services, no-match results, interrupted streams, and partial-output retention. A failed, stopped, or incomplete stream must not be reported as completed. Retries must not overwrite original exchanges.
- The current bridge uses a 180-second `urlopen` timeout. Specify exact timeout boundaries before presenting an end-to-end duration or changing the policy.

## Evidence and relationships

- Report searched, matched, and selected counts separately, with exact relative source paths, excerpts supplied, lengths, retrieval duration, and skipped or failed reads. The current bridge can skip unreadable files, so an incomplete scan must not be presented as complete.
- Persist exactly what was supplied to the model. Distinguish material existing in the vault, material retrieved, material supplied, and relationships supported by evidence. Retrieved material is not automatically authoritative and is not the whole vault.
- Define a structured relationship record with source references, explicit claims, provenance, uncertainty, and any human authority decisions. Do not construct a relationship merely because a response asserts it or animate tree growth merely because generation completed.

## Conversation and storage

- Design durable, atomic storage for original messages, request and conversation IDs, model/settings used, exact context supplied, evidence snapshots, timestamps, terminal state, errors, and available metrics. A save indicator must only confirm persistence after the appropriate storage transaction succeeds.
- Explicitly separate displayed history from messages actually sent as context. The current bridge submits one question with retrieved excerpts, not previous turns; any change to that policy requires review.
- Define how unresolved questions become explicitly recorded items, rather than inferring them from messages. Review concurrency, restart recovery, export/import, backups, retention, and local sensitive-data handling.
