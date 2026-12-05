"""JobHunt Python worker.

Phase 0: only a health check, so deployment is set up from day one.
Phase 1 adds: resume file parsing (PDF/DOCX to Markdown) and Playwright
crawling for Taiwanese career pages that have no ATS or JSON-LD.
"""

from fastapi import FastAPI

app = FastAPI(title="jobhunt-worker")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
