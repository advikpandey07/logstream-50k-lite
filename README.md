# LogStream 50K (Lite) — Zero-Jank Virtualized Terminal

A high-performance browser log inspector built with **pure Vanilla HTML, CSS, and JavaScript** that renders **50,000 initial server logs** plus **25 live streaming logs/second** smoothly while strictly guaranteeing:

```js
document.querySelectorAll('.log-row').length <= 60
```

## Screenshots

| Live Streaming & Dashboard | Level Filter & Keyword Search |
| :---: | :---: |
# Live Streaming<img width="1200" height="680" alt="01-live-stream" src="https://github.com/user-attachments/assets/44e4cf7e-6ec9-4bfb-a8a3-098251fdb68a" />
# Filtered Search<img width="1200" height="680" alt="02-filter-search" src="https://github.com/user-attachments/assets/fd270ec0-e56a-4c79-ab7a-6b96ad8be04e" />


## Features

- **Hard 60-Node DOM Cap**: Reuses a fixed pool of 60 `.log-row` DOM nodes positioned inside a full-height spacer container via `transform: translateY(...)` with `will-change: transform`.
- **Sticky Auto-Scroll**: Automatically stays pinned to the bottom during live streaming, pauses immediately when scrolling up, and displays a floating **Jump to Latest** button.
- **Level Filtering**: Instant filtering by `ALL`, `INFO`, `WARN`, `ERROR`, and `DEBUG` across both historical and incoming logs.
- **Live Search & Regex (`.*`)**: Real-time keyword/regex search with safe `<mark>` highlighting (XSS-safe via `createTextNode` / `textContent`), inline regex error handling, and **Next / Previous Match** navigation (`Enter` / `Shift+Enter`).
- **Live Stats & Sparkline**: Displays Total Logs, Filtered Count, Active DOM Nodes (`60 / 60`), FPS, Pause/Resume toggle, and a real-time HTML5 Canvas error-rate sparkline.

## Project Structure

```text
logstream-50k-lite/
├── index.html
├── styles.css
├── generator.js
├── app.js
├── README.md
└── screenshots/
    ├── 01-live-stream.png
    └── 02-filter-search.png
```

## Getting Started

1. Clone the repository:
   ```bash
   git clone https://github.com/advikpandey07/logstream-50k-lite.git
   cd logstream-50k-lite
   ```
2. Open `index.html` directly in your browser (or serve it with VS Code Live Server / `npx serve .`).

---

## README Questions

### Question 01
> Show me how you update `.log-row` elements on scroll. Are you reusing a fixed pool of nodes or re-rendering the visible slice, and how do you guarantee it never goes above 60 nodes even if I zoom out?

I **reuse a fixed pool of exactly 60 `.log-row` nodes** (`MAX_POOL_SIZE = 60`). At startup, `app.js` creates 60 rows once inside a `DocumentFragment` and appends them to `#pool-container`.

On every scroll event (batched through `requestAnimationFrame(render)`), `getVisibleRange()` calculates the visible window and caps `visibleCount` at `MAX_POOL_SIZE`:

```js
const visibleCount = Math.min(MAX_POOL_SIZE, Math.ceil(viewportHeight / rowHeight) + overscan * 2);
```

Even if the user zooms out so far that `viewportHeight / rowHeight` exceeds 60, the loop only iterates `for (let i = 0; i < MAX_POOL_SIZE; i++)` and repositions existing nodes with `transform: translateY(...)` and updates their text safely via `textContent`. No new `.log-row` nodes are ever created after initialization.

### Question 02
> While 25 new logs are coming in every second, how does your code know the difference between me scrolling up and your own auto-scroll? Also, how does "Next Match" figure out the exact `scrollTop` when a level filter is turned on?

- **Programmatic vs. User Scroll**: Whenever `scrollToBottom()` or `jumpToMatch()` updates `viewport.scrollTop`, it sets a flag `isProgrammaticScroll = true` and resets it on the next `requestAnimationFrame`. In the `scroll` event listener, `stickyBottom` is only recalculated when `!isProgrammaticScroll`. If the user scrolls upward so `distanceFromBottom > 40`, `stickyBottom` becomes `false` and the **Jump to Latest** button appears.
- **Exact `scrollTop` with a Level Filter**: `filteredIndices` stores the mapping from each filtered row position to its index in `allLogs`. When searching, `matchPositions` stores the **filtered row indices** (not raw `allLogs` indices). When clicking **Next Match**, `jumpToMatch()` grabs `targetFilteredRow = matchPositions[activeMatchIdx]` and computes:
  ```js
  const targetScrollTop = Math.max(
    0,
    targetFilteredRow * ROW_HEIGHT - viewport.clientHeight / 2 + ROW_HEIGHT / 2
  );
  ```

## Author
**Advik Pandey**
