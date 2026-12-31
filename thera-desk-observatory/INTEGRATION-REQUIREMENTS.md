# Integration requirements for review

This is a requirements handoff, not authorization to modify the bridge or implement a service. The prototype is disconnected and its content security policy blocks network access.

## Local service and access

- Define a loopback-only, access-controlled API and browser origin/CORS policy, with explicit consent for all vault access. Review how local pages and other processes are prevented from issuing unauthorized requests.
- The repaired bridge is currently a command-line program. It searches for matches and prints an answer or error; it does not expose a browser API, structured source records, or conversation history.

## Retrieval and evidence

- Report documents searched, matched, and actually sent as separate measurements. Include exact relative paths, excerpts, excerpt lengths, errors or skips, and retrieval duration; preserve the exact material delivered with each response.
- Account for the bridge's existing skipped file-read errors rather than treating an incomplete scan as a complete vault search. Retrieved material is evidence, not automatically authoritative, and is not the whole vault.
- Preserve the current model, prompt, and retrieval behavior unless a change is separately reviewed and authorized.

## Streaming and outcomes

- Define a streaming protocol that distinguishes final-answer deltas, any actually returned reasoning fields, status transitions, final statistics, errors, and end-of-stream. Verify the installed Ollama/model behavior, field availability, and units; never infer reasoning, model loading, or completion from silence.
- Define request IDs and cancellation, timeout, connection, no-match, partial-output, and interrupted-stream semantics. A cancellation or failure must not appear as completion; already received output must remain available.
- The existing bridge uses a 180-second `urlopen` timeout. Establish the intended timeout policy and exact start/end boundaries before reporting a total request timeout. Changing to streaming requires review.

## History and context

- Define durable, atomic storage for original messages, model and settings actually used, source snapshots, actual context sent for each request, timestamps, terminal outcomes, errors, and returned metrics.
- Distinguish the displayed conversation from messages actually sent to the model. The current bridge submits a single question with retrieved excerpts, not previous conversation messages; changing that context policy requires explicit review and authorization.
- Decide how to resume conversations, handle concurrent requests and tabs, export/import, backups, retention, and sensitive local content. Avoid silently rewriting or reconstructing original messages.
