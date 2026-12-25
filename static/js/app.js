/**
 * Quote Generator with History — Frontend JavaScript
 * ---------------------------------------------------
 * Communicates strictly with the Flask backend endpoints:
 *   - GET /api/quote
 *   - GET /api/history
 */

(() => {
    "use strict";

    // DOM Elements
    const siteHeader = document.getElementById("siteHeader");
    const navToggle = document.getElementById("navToggle");
    const navLinks = document.getElementById("navLinks");
    const navItems = document.querySelectorAll(".nav-link");

    const quoteDisplay = document.getElementById("quoteDisplay");
    const quoteText = document.getElementById("quoteText");
    const quoteAuthor = document.getElementById("quoteAuthor");
    const statusBanner = document.getElementById("statusBanner");

    const newQuoteBtn = document.getElementById("newQuoteBtn");
    const btnSpinner = document.getElementById("btnSpinner");
    const btnLabel = document.getElementById("btnLabel");

    const copyQuoteBtn = document.getElementById("copyQuoteBtn");
    const copyLabel = document.getElementById("copyLabel");

    const historyGrid = document.getElementById("historyGrid");
    const historyCount = document.getElementById("historyCount");
    const emptyState = document.getElementById("emptyState");
    const historyError = document.getElementById("historyError");
    const historyErrorText = document.getElementById("historyErrorText");

    const CARD_THEMES = ["theme-purple", "theme-blue", "theme-pink", "theme-orange"];
    const FRIENDLY_ERROR =
        "☕ Oops! We couldn't fetch a new quote right now. Please try again.";

    let isFetchingQuote = false;
    let currentQuote = {
        text: "Success is not final, failure is not fatal: it is the courage to continue that counts.",
        author: "Winston Churchill",
    };

    // -----------------------------------------------------------------------
    // Helpers
    // -----------------------------------------------------------------------
    function setLoadingState(loading) {
        isFetchingQuote = loading;
        newQuoteBtn.disabled = loading;
        btnSpinner.hidden = !loading;
        btnLabel.textContent = loading
            ? "✨ Finding inspiration..."
            : "✨ Get New Quote";
    }

    function showStatus(message, type = "error") {
        statusBanner.textContent = message;
        statusBanner.className = `status-banner ${type}`;
        statusBanner.hidden = false;
    }

    function clearStatus() {
        statusBanner.hidden = true;
        statusBanner.textContent = "";
    }

    function updateFeaturedQuote(text, author, animate = true) {
        currentQuote = { text, author };

        if (animate) {
            quoteDisplay.classList.remove("quote-animate");
            // Trigger reflow so the CSS animation replays smoothly
            void quoteDisplay.offsetWidth;
        }

        quoteText.textContent = `"${text}"`;
        quoteAuthor.textContent = `— ${author}`;

        if (animate) {
            quoteDisplay.classList.add("quote-animate");
        }
    }

    function formatTimestamp(rawTimestamp) {
        if (!rawTimestamp) {
            return "Recently saved";
        }

        // SQLite CURRENT_TIMESTAMP produces "YYYY-MM-DD HH:MM:SS" in UTC
        const isoLike = rawTimestamp.includes("T")
            ? rawTimestamp
            : `${rawTimestamp.replace(" ", "T")}Z`;
        const date = new Date(isoLike);

        if (Number.isNaN(date.getTime())) {
            return rawTimestamp;
        }

        const datePart = date.toLocaleDateString(undefined, {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
        const timePart = date.toLocaleTimeString(undefined, {
            hour: "numeric",
            minute: "2-digit",
        });
        return `${datePart} · ${timePart}`;
    }

    function createSvgIcon(pathMarkup) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("viewBox", "0 0 24 24");
        svg.setAttribute("fill", "none");
        svg.setAttribute("stroke", "currentColor");
        svg.setAttribute("stroke-width", "2");
        svg.setAttribute("stroke-linecap", "round");
        svg.setAttribute("stroke-linejoin", "round");
        svg.setAttribute("aria-hidden", "true");
        svg.classList.add("history-icon");
        svg.innerHTML = pathMarkup;
        return svg;
    }

    function buildHistoryCard(item, index) {
        const card = document.createElement("article");
        const themeClass = CARD_THEMES[index % CARD_THEMES.length];
        card.className = `history-card ${themeClass}`;
        card.style.animationDelay = `${Math.min(index * 45, 360)}ms`;

        const top = document.createElement("div");
        top.className = "history-card-top";

        const badge = document.createElement("span");
        badge.className = "history-number";
        badge.textContent = String(index + 1).padStart(2, "0");

        const icon = document.createElement("span");
        icon.className = "history-quote-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.textContent = "❝";

        top.append(badge, icon);

        const textEl = document.createElement("p");
        textEl.className = "history-quote-text";
        textEl.textContent = `"${item.text}"`;

        const footer = document.createElement("div");
        footer.className = "history-card-footer";

        const authorWrap = document.createElement("span");
        authorWrap.className = "history-meta-item history-author";
        authorWrap.appendChild(
            createSvgIcon(
                '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle>'
            )
        );
        const authorName = document.createElement("span");
        authorName.textContent = item.author || "Unknown";
        authorWrap.appendChild(authorName);

        const dateWrap = document.createElement("span");
        dateWrap.className = "history-meta-item history-date";
        dateWrap.appendChild(
            createSvgIcon(
                '<circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline>'
            )
        );
        const dateText = document.createElement("time");
        dateText.dateTime = item.fetched_at || "";
        dateText.textContent = formatTimestamp(item.fetched_at);
        dateWrap.appendChild(dateText);

        footer.append(authorWrap, dateWrap);
        card.append(top, textEl, footer);
        return card;
    }

    // -----------------------------------------------------------------------
    // Backend API Calls
    // -----------------------------------------------------------------------
    async function loadHistory({ syncLatestQuote = false } = {}) {
        try {
            const response = await fetch("/api/history", {
                headers: { Accept: "application/json" },
            });

            if (!response.ok) {
                throw new Error(`History request failed (${response.status})`);
            }

            const items = await response.json();
            if (!Array.isArray(items)) {
                throw new Error("Invalid history response format.");
            }

            historyError.hidden = true;
            historyGrid.innerHTML = "";

            if (items.length === 0) {
                emptyState.hidden = false;
                historyCount.textContent = "0 saved quotes";
                return;
            }

            emptyState.hidden = true;
            historyCount.textContent =
                items.length === 1
                    ? "Latest 1 saved quote"
                    : `Latest ${items.length} saved quotes`;

            const fragment = document.createDocumentFragment();
            items.forEach((item, index) => {
                fragment.appendChild(buildHistoryCard(item, index));
            });
            historyGrid.appendChild(fragment);

            // On first page load, display the most recently saved quote from SQLite
            if (syncLatestQuote && items[0]?.text) {
                updateFeaturedQuote(items[0].text, items[0].author || "Unknown", false);
            }
        } catch (error) {
            console.error("Failed to load quote history:", error);
            historyErrorText.textContent =
                "We couldn't load your quote history right now. Please try again.";
            historyError.hidden = false;

            // Only show "couldn't load" count if nothing is currently displayed
            if (historyGrid.children.length === 0) {
                historyCount.textContent = "History unavailable";
                emptyState.hidden = true;
            }
        }
    }

    async function fetchNewQuote() {
        if (isFetchingQuote) {
            return;
        }

        clearStatus();
        setLoadingState(true);

        try {
            const response = await fetch("/api/quote", {
                headers: { Accept: "application/json" },
            });

            let data;
            try {
                data = await response.json();
            } catch {
                throw new Error("Received non-JSON response from server.");
            }

            if (!response.ok || data.success === false || !data.quote) {
                showStatus(FRIENDLY_ERROR, "error");
                return;
            }

            updateFeaturedQuote(data.quote, data.author || "Unknown", true);

            if (data.saved === false) {
                showStatus(
                    "✨ This inspiring quote was already in your history, so no duplicate was added.",
                    "info"
                );
            }

            await loadHistory();
        } catch (error) {
            console.error("Failed to fetch new quote:", error);
            showStatus(FRIENDLY_ERROR, "error");
        } finally {
            setLoadingState(false);
        }
    }

    async function copyCurrentQuote() {
        const formatted = `"${currentQuote.text}" — ${currentQuote.author}`;
        try {
            await navigator.clipboard.writeText(formatted);
            copyLabel.textContent = "Copied!";
            setTimeout(() => {
                copyLabel.textContent = "Copy";
            }, 1800);
        } catch {
            showStatus("Select the quote text above to copy it manually.", "info");
        }
    }

    // -----------------------------------------------------------------------
    // Navigation & UI Events
    // -----------------------------------------------------------------------
    newQuoteBtn.addEventListener("click", fetchNewQuote);
    copyQuoteBtn.addEventListener("click", copyCurrentQuote);

    navToggle.addEventListener("click", () => {
        const isOpen = navLinks.classList.toggle("open");
        navToggle.classList.toggle("open", isOpen);
        navToggle.setAttribute("aria-expanded", String(isOpen));
    });

    navItems.forEach((link) => {
        link.addEventListener("click", () => {
            navLinks.classList.remove("open");
            navToggle.classList.remove("open");
            navToggle.setAttribute("aria-expanded", "false");

            navItems.forEach((item) => item.classList.remove("active"));
            link.classList.add("active");
        });
    });

    window.addEventListener(
        "scroll",
        () => {
            siteHeader.classList.toggle("scrolled", window.scrollY > 12);
        },
        { passive: true }
    );

    // Highlight active section on scroll
    const sections = document.querySelectorAll("main section[id]");
    if ("IntersectionObserver" in window) {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        const targetId = `#${entry.target.id}`;
                        navItems.forEach((link) => {
                            link.classList.toggle(
                                "active",
                                link.getAttribute("href") === targetId
                            );
                        });
                    }
                });
            },
            { rootMargin: "-35% 0px -55% 0px" }
        );
        sections.forEach((section) => observer.observe(section));
    }

    // Initial load: populate history from SQLite and display the latest quote if present
    loadHistory({ syncLatestQuote: true });
})();
