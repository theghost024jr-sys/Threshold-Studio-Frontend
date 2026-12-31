from pathlib import Path
from urllib.request import Request, urlopen
from urllib.error import URLError, HTTPError
import json
import sys

VAULT = Path(r"C:\Threshold\theghost").resolve()
MODEL = "qwen3:4b"
OLLAMA_URL = "http://127.0.0.1:11434/api/chat"

MAX_FILES = 6
MAX_EXCERPT = 800


def search_vault(question):
    terms = [
        word.lower()
        for word in question.split()
        if len(word) >= 4
    ]

    if not terms:
        return []

    results = []

    for file in VAULT.rglob("*.md"):
        try:
            if not file.is_file() or file.is_symlink():
                continue

            if not file.resolve().is_relative_to(VAULT):
                continue

            text = file.read_text(encoding="utf-8-sig")
            lower = text.lower()

            score = sum(lower.count(term) for term in terms)

            if score == 0:
                continue

            positions = [
                lower.find(term)
                for term in terms
                if term in lower
            ]

            position = min(positions)
            start = max(0, position - 150)

            excerpt = text[start:start + MAX_EXCERPT]

            results.append(
                (score, str(file.relative_to(VAULT)), excerpt)
            )

        except (OSError, UnicodeError):
            continue

    results.sort(key=lambda item: item[0], reverse=True)
    return results[:MAX_FILES]


def ask_thera(question):
    results = search_vault(question)

    if not results:
        print("No matching vault documents found.")
        return

    context = "\n\n".join(
        f"SOURCE: {path}\nEXCERPT:\n{excerpt}"
        for _, path, excerpt in results
    )

    system_message = """
You are Thera, participating in the Threshold project.

You are receiving excerpts retrieved from TheGhost vault.

Important boundaries:
- Retrieved documents are evidence, not automatic authority.
- Do not infer authority from filename, date, or search ranking.
- Distinguish established facts from interpretations.
- Identify contradictions without resolving them arbitrarily.
- Do not invent missing information.
- Cite source file paths when discussing vault content.
- Keep responses concise.
- Search results are a limited sample, not the entire vault.
- Never claim that no other documents exist based on retrieved excerpts.
- Distinguish retrieved evidence from complete vault knowledge.
- If evidence is insufficient, state what remains unknown.
- You have no permission to modify vault files.
"""

    user_message = (
        f"QUESTION:\n{question}\n\n"
        f"VAULT EVIDENCE:\n{context}"
    )

    payload = {
        "model": MODEL,
        "think": False,
        "messages": [
            {"role": "system", "content": system_message},
            {"role": "user", "content": user_message},
        ],
        "stream": False,
        "options": {
            "num_predict": 1024,
        },
    }

    request = Request(
        OLLAMA_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urlopen(request, timeout=180) as response:
            result = json.loads(response.read().decode("utf-8"))

        answer = result.get("message", {}).get("content", "")
        print(answer if answer.strip() else "Thera returned no text.")

    except (URLError, HTTPError, TimeoutError) as error:
        print(f"Ollama connection error: {error}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print('Usage: python ask_thera_repaired.py "Your question"')
        sys.exit(1)

    question = " ".join(sys.argv[1:])
    ask_thera(question)