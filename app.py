"""
Quote Generator with History - Flask Backend
-------------------------------------------
Fetches inspirational quotes from the DummyJSON API via the Python `requests`
library, persists unique quotes in SQLite (`quotes.db`), and serves a clean
REST-style API consumed by the frontend.
"""

from __future__ import annotations

import logging
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any

import requests
from flask import Flask, jsonify, render_template

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent
DATABASE_PATH = BASE_DIR / "quotes.db"

# External quote API (called ONLY from the Flask backend, never the browser)
API_URL = os.environ.get("QUOTE_API_URL", "https://dummyjson.com/quotes/random")
API_TIMEOUT = float(os.environ.get("QUOTE_API_TIMEOUT", "5"))
MAX_DUPLICATE_RETRIES = 3

# Configure simple structured logging for debugging server-side issues
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
)
logger = logging.getLogger(__name__)

app = Flask(__name__)


# ---------------------------------------------------------------------------
# Database Helpers
# ---------------------------------------------------------------------------
def get_db_connection() -> sqlite3.Connection:
    """Open a connection to the persistent SQLite database."""
    conn = sqlite3.connect(DATABASE_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    """Create the history table if it does not already exist.

    Existing records are always preserved across server restarts.
    """
    with closing(get_db_connection()) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                text TEXT NOT NULL UNIQUE,
                author TEXT NOT NULL,
                fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        conn.commit()


def quote_exists(conn: sqlite3.Connection, text: str) -> bool:
    """Check whether a quote with the exact same text is already stored."""
    row = conn.execute(
        "SELECT id FROM history WHERE text = ?",
        (text,),
    ).fetchone()
    return row is not None


def save_quote(conn: sqlite3.Connection, text: str, author: str) -> bool:
    """Insert a new quote if it does not already exist.

    Returns True when a new row is inserted, False if it was already stored.
    The UNIQUE constraint on `text` enforces duplicate prevention at the
    database level even under concurrent requests.
    """
    if quote_exists(conn, text):
        return False

    try:
        conn.execute(
            """
            INSERT INTO history (text, author, fetched_at)
            VALUES (?, ?, CURRENT_TIMESTAMP)
            """,
            (text, author),
        )
        conn.commit()
        return True
    except sqlite3.IntegrityError:
        # Duplicate detected by SQLite's UNIQUE constraint
        return False


def fetch_quote_from_api() -> tuple[str, str]:
    """Fetch a single random quote from the external API.

    Raises:
        requests.RequestException: On timeout, network error, or bad HTTP status.
        ValueError: When the API payload is invalid or missing the quote text.
    """
    response = requests.get(API_URL, timeout=API_TIMEOUT)
    response.raise_for_status()

    try:
        payload: Any = response.json()
    except ValueError as exc:
        raise ValueError("External API returned invalid JSON.") from exc

    if not isinstance(payload, dict):
        raise ValueError("External API returned an unexpected payload shape.")

    quote_text = payload.get("quote")
    author = payload.get("author")

    if not isinstance(quote_text, str) or not quote_text.strip():
        raise ValueError("External API response did not include a valid quote.")

    cleaned_quote = quote_text.strip()
    cleaned_author = (
        author.strip() if isinstance(author, str) and author.strip() else "Unknown"
    )
    return cleaned_quote, cleaned_author


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------
@app.route("/")
def index():
    """Serve the main Quote Generator web application."""
    return render_template("index.html")


@app.route("/api/quote", methods=["GET"])
def get_new_quote():
    """Fetch a random quote from the external API and persist it if new.

    If the returned quote is already in SQLite, retries a few times to try to
    deliver a fresh quote without storing duplicates.
    """
    last_quote: str | None = None
    last_author: str | None = None
    saved = False

    try:
        with closing(get_db_connection()) as conn:
            for attempt in range(1, MAX_DUPLICATE_RETRIES + 1):
                quote_text, author = fetch_quote_from_api()
                last_quote, last_author = quote_text, author

                if save_quote(conn, quote_text, author):
                    saved = True
                    break

                logger.info(
                    "Duplicate quote received (attempt %d/%d); retrying.",
                    attempt,
                    MAX_DUPLICATE_RETRIES,
                )

    except requests.Timeout:
        logger.warning("Quote API request timed out after %ss.", API_TIMEOUT)
        return (
            jsonify(
                {
                    "success": False,
                    "message": "We couldn't fetch a new quote right now. Please try again.",
                }
            ),
            502,
        )
    except requests.RequestException as exc:
        logger.warning("Quote API request failed: %s", exc)
        return (
            jsonify(
                {
                    "success": False,
                    "message": "We couldn't fetch a new quote right now. Please try again.",
                }
            ),
            502,
        )
    except ValueError as exc:
        logger.warning("Invalid response from Quote API: %s", exc)
        return (
            jsonify(
                {
                    "success": False,
                    "message": "We couldn't fetch a new quote right now. Please try again.",
                }
            ),
            502,
        )
    except sqlite3.Error as exc:
        logger.error("SQLite error while saving quote: %s", exc)
        return (
            jsonify(
                {
                    "success": False,
                    "message": "We couldn't save your quote right now. Please try again.",
                }
            ),
            500,
        )

    return jsonify(
        {
            "success": True,
            "quote": last_quote,
            "author": last_author,
            "saved": saved,
        }
    )


@app.route("/api/history", methods=["GET"])
def get_history():
    """Return the latest 10 saved quotes, ordered newest first."""
    try:
        with closing(get_db_connection()) as conn:
            rows = conn.execute(
                """
                SELECT id, text, author, fetched_at
                FROM history
                ORDER BY fetched_at DESC, id DESC
                LIMIT 10
                """
            ).fetchall()
    except sqlite3.Error as exc:
        logger.error("SQLite error while loading history: %s", exc)
        return (
            jsonify(
                {
                    "success": False,
                    "message": "We couldn't load your quote history right now.",
                }
            ),
            500,
        )

    history = [
        {
            "id": row["id"],
            "text": row["text"],
            "author": row["author"],
            "fetched_at": row["fetched_at"],
        }
        for row in rows
    ]
    return jsonify(history)


# ---------------------------------------------------------------------------
# Graceful Error Handlers
# ---------------------------------------------------------------------------
@app.errorhandler(404)
def handle_not_found(error):
    """Return JSON for unknown API paths; friendly fallback otherwise."""
    return (
        jsonify(
            {
                "success": False,
                "message": "The requested resource was not found.",
            }
        ),
        404,
    )


@app.errorhandler(500)
def handle_internal_error(error):
    """Avoid exposing raw tracebacks on unexpected server errors."""
    logger.error("Unhandled server error: %s", error)
    return (
        jsonify(
            {
                "success": False,
                "message": "Something went wrong on our side. Please try again.",
            }
        ),
        500,
    )


# Ensure database table exists on import (works for both `python app.py` and WSGI)
init_db()


if __name__ == "__main__":
    debug_mode = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="127.0.0.1", port=port, debug=debug_mode)
