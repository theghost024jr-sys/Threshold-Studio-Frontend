from pathlib import Path
import sys

VAULT = Path(r"C:\Threshold\theghost").resolve()
MAX_RESULTS = 5
MAX_EXCERPT = 600


def search_vault(query):
    terms = query.lower().split()
    results = []

    for file in VAULT.rglob("*.md"):
        try:
            # Ignore symlinks and paths outside the vault.
            if not file.is_file() or file.is_symlink():
                continue

            resolved = file.resolve()
            if not resolved.is_relative_to(VAULT):
                continue

            text = file.read_text(encoding="utf-8-sig")
            lower_text = text.lower()

            if not all(term in lower_text for term in terms):
                continue

            score = sum(lower_text.count(term) for term in terms)
            position = lower_text.find(terms[0])
            start = max(0, position - 150)
            excerpt = text[start:start + MAX_EXCERPT]

            results.append((score, file.relative_to(VAULT), excerpt))

        except (OSError, UnicodeError):
            continue

    results.sort(key=lambda item: item[0], reverse=True)

    for score, path, excerpt in results[:MAX_RESULTS]:
        print(f"\nFILE: {path}")
        print(f"MATCHES: {score}")
        print(f"EXCERPT:\n{excerpt}")
        print("-" * 50)

    print(f"\nTotal matching documents: {len(results)}")


if __name__ == "__main__":
    if len(sys.argv) < 2 or not " ".join(sys.argv[1:]).strip():
        print('Usage: python search_vault.py "search terms"')
        sys.exit(1)

    search_vault(" ".join(sys.argv[1:]))