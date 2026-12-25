# ✨ Quote Generator with History

A complete, responsive **full-stack web application** built with **Python, Flask, SQLite, Requests, HTML5, CSS3, and JavaScript**.

Every time you click **✨ Get New Quote**, the Flask backend securely fetches a random inspirational quote from the DummyJSON API using Python `requests`, checks SQLite to prevent duplicate quotes, saves new quotes into `quotes.db`, updates the quote card with a smooth animation, and refreshes your **latest 10 saved quotes**.

![Quote Generator Screenshot](screenshots/quote-generator.png)

---

## 🌟 Features

- **Random Quote Generation** — Fetches fresh inspirational quotes from an external API exclusively through the Flask backend.
- **Flask REST-Style Backend** — Clean separation between server-side API integration and client-side UI.
- **SQLite History Persistence** — Stores fetched quotes in `quotes.db`, preserved automatically across server restarts.
- **Latest 10 Quotes** — Displays the 10 most recently saved quotes, ordered newest first, in a colorful two-column grid (single column on mobile).
- **Database-Level Duplicate Prevention** — Uses both an existence query and a SQLite `UNIQUE` constraint on the quote `text` column so duplicate quotes are never stored.
- **Graceful API Error Handling** — Handles timeouts, network failures, HTTP errors, and invalid API payloads with HTTP `502` JSON responses and friendly user messages while keeping existing quotes and history visible.
- **Responsive Modern UI** — Glassmorphism quote card, sunrise hero banner, alternating pastel history cards, loading spinner, copy-to-clipboard button, smooth animations, and mobile navigation menu.
- **Safe Frontend Rendering** — Uses `textContent` and DOM helpers to prevent XSS injection from external API data.

---

## 🛠️ Technologies Used

- **Backend:** Python 3, Flask, SQLite (`sqlite3`), Requests
- **Frontend:** HTML5, CSS3, Vanilla JavaScript, Fetch API
- **External API:** `https://dummyjson.com/quotes/random` (called from Flask only, with `timeout=5`)

---

## 📁 Project Structure

```text
quote-generator-app/
│
├── app.py                     # Flask application, API routes, SQLite logic
├── quotes.db                  # SQLite database (auto-created on startup)
├── requirements.txt           # Python dependencies
├── README.md                  # Project documentation
├── .gitignore                 # Ignored files for GitHub
│
├── templates/
│   └── index.html             # Main Jinja2 HTML template
│
├── static/
│   ├── css/
│   │   └── style.css          # Responsive styling & animations
│   ├── js/
│   │   └── app.js             # Fetch API integration & UI interactions
│   └── images/
│       ├── hero.jpg           # Inspirational sunrise mountain hero banner
│       ├── books.jpg          # Open book & coffee editorial photo
│       └── decoration.png     # Custom vector-style quote illustration
│
└── screenshots/
    └── quote-generator.png    # Application screenshot
```

---

## 🚀 Setup Instructions

### 1. Clone the repository

```bash
git clone <repository-url>
cd quote-generator-app
```

### 2. Create and activate a virtual environment

**Windows (PowerShell / Command Prompt):**

```bash
python -m venv venv
venv\Scripts\activate
```

**macOS / Linux:**

```bash
python3 -m venv venv
source venv/bin/activate
```

### 3. Install dependencies

```bash
pip install -r requirements.txt
```

### 4. Run the application

```bash
python app.py
```

Open your browser and visit:

```text
http://127.0.0.1:5000
```

> **Note:** `quotes.db` is created automatically on first run if it does not already exist. Existing history is never cleared or overwritten when Flask restarts.

---

## 📡 API Documentation

### `GET /`

Loads the main Quote Generator web application (`templates/index.html`).

### `GET /api/quote`

Calls `https://dummyjson.com/quotes/random` from the Flask backend using `requests.get(API_URL, timeout=5)`:

- Checks whether the quote text already exists in SQLite (`SELECT id FROM history WHERE text = ?`).
- If it already exists, retries up to 3 times to try to fetch a new unique quote without inserting duplicates.
- Saves new quotes into the `history` table.

**Success Response (`200 OK`):**

```json
{
    "success": true,
    "quote": "Success is not final, failure is not fatal: it is the courage to continue that counts.",
    "author": "Winston Churchill",
    "saved": true
}
```

**API Failure / Timeout Response (`502 Bad Gateway`):**

```json
{
    "success": false,
    "message": "We couldn't fetch a new quote right now. Please try again."
}
```

The frontend displays a friendly message (`☕ Oops! We couldn't fetch a new quote right now. Please try again.`) while keeping the current quote and history visible.

### `GET /api/history`

Returns the latest **10** saved quotes from SQLite, sorted newest first.

**Success Response (`200 OK`):**

```json
[
    {
        "id": 10,
        "text": "Example quote",
        "author": "Example Author",
        "fetched_at": "2026-12-25 08:30:00"
    }
]
```

---

## 🗄️ Database Schema

```sql
CREATE TABLE IF NOT EXISTS history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL UNIQUE,
    author TEXT NOT NULL,
    fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## ⚙️ Optional Environment Variables

| Variable | Default | Description |
| :--- | :--- | :--- |
| `QUOTE_API_URL` | `https://dummyjson.com/quotes/random` | External quotes endpoint called by Flask |
| `QUOTE_API_TIMEOUT` | `5` | Request timeout in seconds |
| `PORT` | `5000` | Port for the Flask development server |
| `FLASK_DEBUG` | `false` | Enable Flask debug mode (`true` / `false`) |

---

## ✅ Testing Checklist

- **Quote Generation:** Clicking **✨ Get New Quote** fetches a random quote via `/api/quote` and animates it into view.
- **History Refresh:** Each newly fetched quote immediately appears at the top of **📖 Quote History**.
- **Last 10 Limit:** Generating more than 10 quotes keeps only the 10 newest records displayed.
- **Duplicate Prevention:** Duplicate quotes are rejected at both the application check and the SQLite `UNIQUE` constraint.
- **Persistence:** Stopping and restarting Flask preserves all saved quotes in `quotes.db`.
- **API Failure Handling:** Pointing `QUOTE_API_URL` at an unreachable address or forcing a timeout returns HTTP `502` with friendly JSON — never a Flask error page.
- **Responsive Design:** Tested cleanly across desktop and mobile viewports with zero horizontal scrolling.

---

## 📄 License

This project is open source and built for learning and portfolio demonstration.
