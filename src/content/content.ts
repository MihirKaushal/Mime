import type { RuntimeMessage } from "../shared/messages";
import type {
  CalendarEntry,
  MimeSettings,
  StoredNote,
  WeatherResult
} from "../shared/types";

(() => {
  const ROOT_ID = "mime-ai-gesture-assistant-root";
  if (document.getElementById(ROOT_ID)) {
    return;
  }

  const root = document.createElement("div");
  root.id = ROOT_ID;
  root.style.cssText =
    "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;";
  (document.body ?? document.documentElement).append(root);

  const shadow = root.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host {
      color: #f5f7ff;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-synthesis: none;
    }
    * { box-sizing: border-box; }
    button, input, textarea { font: inherit; }
    button { cursor: pointer; }
    .mime-panel, .mime-card, .mime-toast {
      pointer-events: auto;
      color: #f5f7ff;
      background: rgba(16, 19, 31, .94);
      border: 1px solid rgba(171, 181, 214, .18);
      box-shadow: 0 24px 80px rgba(0, 0, 0, .42);
      backdrop-filter: blur(20px);
    }
    .mime-card {
      position: fixed;
      top: 24px;
      right: 24px;
      width: min(360px, calc(100vw - 48px));
      border-radius: 22px;
      overflow: hidden;
      animation: mime-enter 180ms ease-out;
    }
    .mime-panel {
      position: fixed;
      top: 16px;
      right: 16px;
      bottom: 16px;
      width: min(520px, calc(100vw - 32px));
      border-radius: 24px;
      overflow: hidden;
      animation: mime-slide 220ms ease-out;
    }
    .mime-modal-wrap {
      position: fixed;
      inset: 0;
      display: grid;
      place-items: center;
      padding: 24px;
      pointer-events: auto;
      background: rgba(5, 7, 13, .62);
      backdrop-filter: blur(8px);
    }
    .mime-modal {
      width: min(780px, 100%);
      max-height: min(760px, calc(100vh - 48px));
      overflow: auto;
      border-radius: 24px;
      color: #f5f7ff;
      background: #111522;
      border: 1px solid rgba(171, 181, 214, .18);
      box-shadow: 0 30px 100px rgba(0, 0, 0, .55);
    }
    .mime-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      min-height: 62px;
      padding: 12px 16px 12px 20px;
      border-bottom: 1px solid rgba(171, 181, 214, .12);
    }
    .mime-title { display: grid; gap: 2px; }
    .mime-title strong { font-size: 15px; letter-spacing: -.01em; }
    .mime-title span { color: #929cb7; font-size: 11px; }
    .mime-close, .mime-icon-button {
      display: grid;
      width: 36px;
      height: 36px;
      place-items: center;
      padding: 0;
      border: 1px solid rgba(171, 181, 214, .15);
      border-radius: 11px;
      background: rgba(255, 255, 255, .04);
      color: #dce2f5;
    }
    .mime-body { padding: 20px; }
    .mime-segments {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 5px;
      padding: 4px;
      border: 1px solid rgba(171, 181, 214, .12);
      border-radius: 12px;
      background: rgba(0, 0, 0, .18);
    }
    .mime-segments button {
      height: 34px;
      border: 0;
      border-radius: 9px;
      background: transparent;
      color: #929cb7;
      font-size: 12px;
      font-weight: 700;
    }
    .mime-segments button[data-active="true"] {
      background: #6f52e5;
      color: white;
      box-shadow: 0 8px 20px rgba(81, 56, 183, .3);
    }
    .mime-time {
      padding: 24px 0 14px;
      color: white;
      font-size: clamp(44px, 12vw, 68px);
      font-variant-numeric: tabular-nums;
      font-weight: 760;
      letter-spacing: -.055em;
      text-align: center;
    }
    .mime-date {
      color: #9ea7bf;
      font-size: 13px;
      text-align: center;
    }
    .mime-actions {
      display: flex;
      justify-content: center;
      gap: 8px;
      margin-top: 18px;
    }
    .mime-button, .mime-button-secondary, .mime-danger {
      min-height: 40px;
      padding: 0 16px;
      border-radius: 11px;
      font-size: 12px;
      font-weight: 750;
    }
    .mime-button {
      border: 0;
      background: linear-gradient(135deg, #8064ff, #5f3fe2);
      color: white;
    }
    .mime-button-secondary {
      border: 1px solid rgba(171, 181, 214, .15);
      background: rgba(255, 255, 255, .04);
      color: #e7eafd;
    }
    .mime-danger {
      border: 1px solid rgba(255, 100, 118, .2);
      background: rgba(255, 80, 99, .08);
      color: #ff9eaa;
    }
    .mime-weather-main {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 20px;
      padding: 8px 0 18px;
    }
    .mime-weather-temp {
      font-size: 58px;
      font-weight: 760;
      letter-spacing: -.06em;
    }
    .mime-weather-icon { font-size: 44px; }
    .mime-muted { color: #939db7; font-size: 12px; line-height: 1.5; }
    .mime-weather-stats {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
    }
    .mime-stat {
      padding: 12px;
      border: 1px solid rgba(171, 181, 214, .1);
      border-radius: 13px;
      background: rgba(255, 255, 255, .025);
    }
    .mime-stat span { display: block; color: #8994af; font-size: 10px; text-transform: uppercase; letter-spacing: .08em; }
    .mime-stat strong { display: block; margin-top: 5px; font-size: 15px; }
    .mime-notes-layout {
      display: grid;
      grid-template-columns: 170px minmax(0, 1fr);
      min-height: calc(100% - 63px);
    }
    .mime-note-list {
      padding: 12px;
      overflow-y: auto;
      border-right: 1px solid rgba(171, 181, 214, .1);
      background: rgba(0, 0, 0, .12);
    }
    .mime-note-list button {
      width: 100%;
      padding: 10px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: #cfd5e8;
      text-align: left;
    }
    .mime-note-list button[data-active="true"] { background: rgba(128, 100, 255, .16); color: white; }
    .mime-note-list strong { display: block; overflow: hidden; font-size: 12px; text-overflow: ellipsis; white-space: nowrap; }
    .mime-note-list span { display: block; margin-top: 3px; color: #7f8aa6; font-size: 10px; }
    .mime-editor {
      display: grid;
      grid-template-rows: auto 1fr auto;
      gap: 12px;
      padding: 18px;
    }
    .mime-input, .mime-textarea {
      width: 100%;
      border: 1px solid rgba(171, 181, 214, .14);
      border-radius: 12px;
      outline: none;
      background: rgba(5, 7, 13, .5);
      color: #f5f7ff;
    }
    .mime-input { height: 42px; padding: 0 12px; font-weight: 700; }
    .mime-textarea { min-height: 340px; padding: 13px; resize: none; line-height: 1.6; }
    .mime-input:focus, .mime-textarea:focus { border-color: #8064ff; box-shadow: 0 0 0 3px rgba(128, 100, 255, .12); }
    .mime-editor-footer { display: flex; align-items: center; justify-content: space-between; color: #7f8aa6; font-size: 10px; }
    .mime-calendar-layout { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(220px, .8fr); }
    .mime-calendar-main { padding: 20px; }
    .mime-calendar-detail { padding: 20px; border-left: 1px solid rgba(171, 181, 214, .1); background: rgba(0, 0, 0, .1); }
    .mime-calendar-toolbar { display: flex; align-items: center; justify-content: space-between; margin-bottom: 16px; }
    .mime-calendar-toolbar strong { font-size: 17px; }
    .mime-weekdays, .mime-calendar-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 5px; }
    .mime-weekdays span { padding: 7px 0; color: #7f8aa6; font-size: 10px; font-weight: 750; text-align: center; }
    .mime-day {
      position: relative;
      aspect-ratio: 1;
      min-height: 42px;
      border: 1px solid transparent;
      border-radius: 12px;
      background: transparent;
      color: #dce1f2;
    }
    .mime-day:hover { background: rgba(255, 255, 255, .04); }
    .mime-day[data-other="true"] { color: #525b73; }
    .mime-day[data-selected="true"] { border-color: #8064ff; background: rgba(128, 100, 255, .16); color: white; }
    .mime-day[data-today="true"]::after, .mime-day[data-event="true"]::after {
      position: absolute;
      bottom: 6px;
      left: 50%;
      width: 4px;
      height: 4px;
      border-radius: 99px;
      background: #8064ff;
      content: "";
      transform: translateX(-50%);
    }
    .mime-day[data-today="true"]::after { background: #49d8b0; }
    .mime-detail-date { margin-bottom: 14px; color: #aeb6cd; font-size: 12px; }
    .mime-field { display: grid; gap: 7px; margin-bottom: 12px; }
    .mime-field label { color: #aeb6cd; font-size: 11px; font-weight: 700; }
    .mime-screenshot { display: block; width: 100%; border-radius: 14px; box-shadow: 0 16px 42px rgba(0, 0, 0, .32); }
    .mime-toast {
      position: fixed;
      left: 50%;
      bottom: 28px;
      max-width: min(420px, calc(100vw - 32px));
      padding: 12px 16px;
      border-radius: 13px;
      font-size: 13px;
      font-weight: 700;
      transform: translateX(-50%);
      animation: mime-toast 220ms ease-out;
    }
    @keyframes mime-enter { from { opacity: 0; transform: translateY(-8px) scale(.98); } }
    @keyframes mime-slide { from { opacity: 0; transform: translateX(24px); } }
    @keyframes mime-toast { from { opacity: 0; transform: translate(-50%, 10px); } }
    @media (max-width: 620px) {
      .mime-calendar-layout { grid-template-columns: 1fr; }
      .mime-calendar-detail { border-top: 1px solid rgba(171, 181, 214, .1); border-left: 0; }
      .mime-notes-layout { grid-template-columns: 120px minmax(0, 1fr); }
    }
  `;
  shadow.append(style);

  chrome.runtime.onMessage.addListener(
    (message: RuntimeMessage, _sender, sendResponse) => {
      if (message.target !== "content") {
        return false;
      }

      switch (message.type) {
        case "PING":
          sendResponse({ ok: true });
          break;
        case "OPEN_TIME":
          void openTime();
          break;
        case "SHOW_WEATHER":
          showWeather(message.payload);
          break;
        case "OPEN_NOTES":
          void openNotes();
          break;
        case "OPEN_CALENDAR":
          void openCalendar();
          break;
        case "SHOW_SCREENSHOT":
          showScreenshot(message.dataUrl);
          break;
        case "SHOW_TOAST":
          showToast(message.message);
          break;
      }

      return false;
    }
  );

  async function openTime(): Promise<void> {
    removeElement("mime-time-card");
    removeElement("mime-weather-card");
    const settings = await getSettings();
    const card = createCard("mime-time-card", "Time", "Point at your wrist");
    const body = card.querySelector<HTMLElement>(".mime-body");
    if (!body) return;

    const segments = document.createElement("div");
    segments.className = "mime-segments";
    const views = [
      ["clock", "Clock"],
      ["timer", "Timer"],
      ["stopwatch", "Stopwatch"]
    ] as const;

    const display = document.createElement("div");
    display.className = "mime-time";
    const subline = document.createElement("div");
    subline.className = "mime-date";
    const actions = document.createElement("div");
    actions.className = "mime-actions";

    let view = settings.defaultTimeView;
    let intervalId: number | undefined;
    let running = false;
    let remainingMs = settings.timerMinutes * 60_000;
    let stopwatchMs = 0;
    let lastTick = performance.now();

    const render = () => {
      segments
        .querySelectorAll("button")
        .forEach((button) =>
          button.setAttribute(
            "data-active",
            String(button.dataset.view === view)
          )
        );
      actions.replaceChildren();

      if (view === "clock") {
        const now = new Date();
        display.textContent = now.toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: settings.clockFormat === "12h"
        });
        subline.textContent = now.toLocaleDateString([], {
          weekday: "long",
          month: "long",
          day: "numeric"
        });
      } else {
        const value = view === "timer" ? remainingMs : stopwatchMs;
        display.textContent = formatDuration(value);
        subline.textContent =
          view === "timer"
            ? `${settings.timerMinutes}-minute timer`
            : "Stopwatch";

        const startButton = actionButton(
          running ? "Pause" : "Start",
          "mime-button",
          () => {
            running = !running;
            lastTick = performance.now();
            render();
          }
        );
        const resetButton = actionButton(
          "Reset",
          "mime-button-secondary",
          () => {
            running = false;
            remainingMs = settings.timerMinutes * 60_000;
            stopwatchMs = 0;
            render();
          }
        );
        actions.append(startButton, resetButton);
      }
    };

    for (const [value, label] of views) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.view = value;
      button.textContent = label;
      button.addEventListener("click", () => {
        view = value;
        running = false;
        render();
      });
      segments.append(button);
    }

    intervalId = window.setInterval(() => {
      const now = performance.now();
      const elapsed = now - lastTick;
      lastTick = now;

      if (running && view === "timer") {
        remainingMs = Math.max(0, remainingMs - elapsed);
        if (remainingMs === 0) {
          running = false;
          showToast("Timer complete.");
        }
      } else if (running && view === "stopwatch") {
        stopwatchMs += elapsed;
      }
      render();
    }, 250);

    card.addEventListener(
      "mime-close",
      () => window.clearInterval(intervalId),
      { once: true }
    );
    body.append(segments, display, subline, actions);
    render();
  }

  function showWeather(weather: WeatherResult): void {
    removeElement("mime-weather-card");
    removeElement("mime-time-card");
    const card = createCard(
      "mime-weather-card",
      weather.location,
      weatherDescription(weather.weatherCode)
    );
    const body = card.querySelector<HTMLElement>(".mime-body");
    if (!body) return;

    const main = document.createElement("div");
    main.className = "mime-weather-main";
    const temp = document.createElement("div");
    temp.className = "mime-weather-temp";
    temp.textContent = `${Math.round(weather.temperature)}°`;
    const icon = document.createElement("div");
    icon.className = "mime-weather-icon";
    icon.textContent = weatherIcon(weather.weatherCode, weather.isDay);
    main.append(temp, icon);

    const stats = document.createElement("div");
    stats.className = "mime-weather-stats";
    stats.append(
      stat("Feels like", `${Math.round(weather.apparentTemperature)}°`),
      stat("Wind", `${Math.round(weather.windSpeed)} mph`)
    );
    body.append(main, stats);
  }

  async function openNotes(): Promise<void> {
    removeElement("mime-notes-panel");
    const panel = createPanel(
      "mime-notes-panel",
      "Mime Notes",
      "Saved locally in your browser"
    );
    const { mimeNotes } = await chrome.storage.local.get("mimeNotes");
    let notes = Array.isArray(mimeNotes)
      ? (mimeNotes as StoredNote[])
      : [];

    if (notes.length === 0) {
      notes = [newNote()];
      await chrome.storage.local.set({ mimeNotes: notes });
    }

    let selectedId = notes[0]?.id ?? "";
    const layout = document.createElement("div");
    layout.className = "mime-notes-layout";
    const list = document.createElement("aside");
    list.className = "mime-note-list";
    const editor = document.createElement("section");
    editor.className = "mime-editor";
    layout.append(list, editor);
    panel.append(layout);

    const render = () => {
      list.replaceChildren();
      const createButton = actionButton(
        "+ New note",
        "mime-button-secondary",
        async () => {
          const note = newNote();
          notes.unshift(note);
          selectedId = note.id;
          await persist();
          render();
        }
      );
      createButton.style.width = "100%";
      createButton.style.marginBottom = "8px";
      list.append(createButton);

      for (const note of notes) {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.active = String(note.id === selectedId);
        const title = document.createElement("strong");
        title.textContent = note.title || "Untitled";
        const date = document.createElement("span");
        date.textContent = new Date(note.updatedAt).toLocaleDateString();
        button.append(title, date);
        button.addEventListener("click", () => {
          selectedId = note.id;
          render();
        });
        list.append(button);
      }

      editor.replaceChildren();
      const note = notes.find((item) => item.id === selectedId);
      if (!note) return;

      const titleInput = document.createElement("input");
      titleInput.className = "mime-input";
      titleInput.placeholder = "Note title";
      titleInput.value = note.title;
      const bodyInput = document.createElement("textarea");
      bodyInput.className = "mime-textarea";
      bodyInput.placeholder = "Write something...";
      bodyInput.value = note.body;
      const footer = document.createElement("footer");
      footer.className = "mime-editor-footer";
      const saved = document.createElement("span");
      saved.textContent = "Changes save automatically";
      const deleteButton = actionButton("Delete", "mime-danger", async () => {
        notes = notes.filter((item) => item.id !== note.id);
        if (notes.length === 0) notes.push(newNote());
        selectedId = notes[0]?.id ?? "";
        await persist();
        render();
      });
      footer.append(saved, deleteButton);

      let saveTimer: number | undefined;
      const scheduleSave = () => {
        note.title = titleInput.value;
        note.body = bodyInput.value;
        note.updatedAt = Date.now();
        window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(async () => {
          await persist();
          saved.textContent = `Saved ${new Date().toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit"
          })}`;
          renderListOnly();
        }, 350);
      };
      titleInput.addEventListener("input", scheduleSave);
      bodyInput.addEventListener("input", scheduleSave);
      editor.append(titleInput, bodyInput, footer);
    };

    const renderListOnly = () => {
      const buttons = list.querySelectorAll<HTMLButtonElement>(
        "button[data-active]"
      );
      buttons.forEach((button, index) => {
        const note = notes[index];
        const title = button.querySelector("strong");
        if (note && title) title.textContent = note.title || "Untitled";
      });
    };

    const persist = async () => {
      await chrome.storage.local.set({ mimeNotes: notes });
    };

    render();
  }

  async function openCalendar(): Promise<void> {
    removeElement("mime-calendar-modal");
    const wrap = document.createElement("div");
    wrap.id = "mime-calendar-modal";
    wrap.className = "mime-modal-wrap";
    const modal = document.createElement("section");
    modal.className = "mime-modal";
    modal.append(createHeader("Mime Calendar", "Dates, events, and notes", wrap));
    wrap.append(modal);
    shadow.append(wrap);

    const { mimeCalendarEntries } = await chrome.storage.local.get(
      "mimeCalendarEntries"
    );
    let entries = Array.isArray(mimeCalendarEntries)
      ? (mimeCalendarEntries as CalendarEntry[])
      : [];
    let visibleMonth = startOfMonth(new Date());
    let selectedDate = toDateKey(new Date());

    const layout = document.createElement("div");
    layout.className = "mime-calendar-layout";
    const main = document.createElement("section");
    main.className = "mime-calendar-main";
    const detail = document.createElement("aside");
    detail.className = "mime-calendar-detail";
    layout.append(main, detail);
    modal.append(layout);

    const persist = async () => {
      await chrome.storage.local.set({ mimeCalendarEntries: entries });
    };

    const render = () => {
      renderMonth();
      renderDetail();
    };

    const renderMonth = () => {
      main.replaceChildren();
      const toolbar = document.createElement("div");
      toolbar.className = "mime-calendar-toolbar";
      const previous = iconButton("‹", () => {
        visibleMonth = new Date(
          visibleMonth.getFullYear(),
          visibleMonth.getMonth() - 1,
          1
        );
        renderMonth();
      });
      const label = document.createElement("strong");
      label.textContent = visibleMonth.toLocaleDateString([], {
        month: "long",
        year: "numeric"
      });
      const next = iconButton("›", () => {
        visibleMonth = new Date(
          visibleMonth.getFullYear(),
          visibleMonth.getMonth() + 1,
          1
        );
        renderMonth();
      });
      toolbar.append(previous, label, next);

      const weekdays = document.createElement("div");
      weekdays.className = "mime-weekdays";
      for (const day of ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]) {
        const element = document.createElement("span");
        element.textContent = day;
        weekdays.append(element);
      }

      const grid = document.createElement("div");
      grid.className = "mime-calendar-grid";
      const firstCell = new Date(
        visibleMonth.getFullYear(),
        visibleMonth.getMonth(),
        1 - visibleMonth.getDay()
      );

      for (let index = 0; index < 42; index += 1) {
        const date = new Date(
          firstCell.getFullYear(),
          firstCell.getMonth(),
          firstCell.getDate() + index
        );
        const key = toDateKey(date);
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mime-day";
        button.textContent = String(date.getDate());
        button.dataset.other = String(
          date.getMonth() !== visibleMonth.getMonth()
        );
        button.dataset.selected = String(key === selectedDate);
        button.dataset.today = String(key === toDateKey(new Date()));
        button.dataset.event = String(
          entries.some((entry) => entry.date === key)
        );
        button.addEventListener("click", () => {
          selectedDate = key;
          render();
        });
        grid.append(button);
      }
      main.append(toolbar, weekdays, grid);
    };

    const renderDetail = () => {
      detail.replaceChildren();
      const date = fromDateKey(selectedDate);
      const heading = document.createElement("strong");
      heading.textContent = "Event & notes";
      const dateLabel = document.createElement("div");
      dateLabel.className = "mime-detail-date";
      dateLabel.textContent = date.toLocaleDateString([], {
        weekday: "long",
        month: "long",
        day: "numeric"
      });

      const entry = entries.find((item) => item.date === selectedDate);
      const titleField = field("Title", "Event title", entry?.title ?? "");
      const notesField = field(
        "Notes",
        "Add details or a reminder",
        entry?.notes ?? "",
        true
      );
      const buttons = document.createElement("div");
      buttons.className = "mime-actions";
      buttons.style.justifyContent = "flex-start";
      const saveButton = actionButton("Save", "mime-button", async () => {
        const title = titleField.input.value.trim();
        const notes = notesField.input.value.trim();
        entries = entries.filter((item) => item.date !== selectedDate);
        if (title || notes) {
          entries.push({
            id: entry?.id ?? crypto.randomUUID(),
            date: selectedDate,
            title,
            notes,
            updatedAt: Date.now()
          });
        }
        await persist();
        showToast("Calendar entry saved.");
        render();
      });
      const deleteButton = actionButton("Clear", "mime-danger", async () => {
        entries = entries.filter((item) => item.date !== selectedDate);
        await persist();
        render();
      });
      buttons.append(saveButton, deleteButton);
      detail.append(
        heading,
        dateLabel,
        titleField.wrapper,
        notesField.wrapper,
        buttons
      );
    };

    render();
  }

  function showScreenshot(dataUrl: string): void {
    removeElement("mime-screenshot-modal");
    const wrap = document.createElement("div");
    wrap.id = "mime-screenshot-modal";
    wrap.className = "mime-modal-wrap";
    const modal = document.createElement("section");
    modal.className = "mime-modal";
    modal.append(
      createHeader("Screenshot captured", "Visible tab area", wrap)
    );
    const body = document.createElement("div");
    body.className = "mime-body";
    const image = document.createElement("img");
    image.className = "mime-screenshot";
    image.src = dataUrl;
    image.alt = "Screenshot of the current tab";
    const actions = document.createElement("div");
    actions.className = "mime-actions";
    const download = document.createElement("a");
    download.className = "mime-button";
    download.style.cssText =
      "display:inline-flex;align-items:center;text-decoration:none;";
    download.href = dataUrl;
    download.download = `mime-screenshot-${new Date()
      .toISOString()
      .replaceAll(":", "-")}.png`;
    download.textContent = "Download";
    actions.append(download);
    body.append(image, actions);
    modal.append(body);
    wrap.append(modal);
    shadow.append(wrap);
  }

  function showToast(message: string): void {
    removeElement("mime-toast");
    const toast = document.createElement("div");
    toast.id = "mime-toast";
    toast.className = "mime-toast";
    toast.textContent = message;
    shadow.append(toast);
    window.setTimeout(() => toast.remove(), 2800);
  }

  function createCard(
    id: string,
    title: string,
    subtitle: string
  ): HTMLElement {
    const card = document.createElement("section");
    card.id = id;
    card.className = "mime-card";
    card.append(createHeader(title, subtitle, card));
    const body = document.createElement("div");
    body.className = "mime-body";
    card.append(body);
    shadow.append(card);
    return card;
  }

  function createPanel(
    id: string,
    title: string,
    subtitle: string
  ): HTMLElement {
    const panel = document.createElement("section");
    panel.id = id;
    panel.className = "mime-panel";
    panel.append(createHeader(title, subtitle, panel));
    shadow.append(panel);
    return panel;
  }

  function createHeader(
    title: string,
    subtitle: string,
    owner: HTMLElement
  ): HTMLElement {
    const header = document.createElement("header");
    header.className = "mime-header";
    const copy = document.createElement("div");
    copy.className = "mime-title";
    const strong = document.createElement("strong");
    strong.textContent = title;
    const span = document.createElement("span");
    span.textContent = subtitle;
    copy.append(strong, span);
    const close = iconButton("×", () => {
      owner.dispatchEvent(new Event("mime-close"));
      owner.remove();
    });
    close.classList.add("mime-close");
    close.setAttribute("aria-label", `Close ${title}`);
    header.append(copy, close);
    return header;
  }

  function actionButton(
    label: string,
    className: string,
    handler: () => void | Promise<void>
  ): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", () => void handler());
    return button;
  }

  function iconButton(
    label: string,
    handler: () => void
  ): HTMLButtonElement {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "mime-icon-button";
    button.textContent = label;
    button.addEventListener("click", handler);
    return button;
  }

  function stat(label: string, value: string): HTMLElement {
    const element = document.createElement("div");
    element.className = "mime-stat";
    const labelElement = document.createElement("span");
    labelElement.textContent = label;
    const valueElement = document.createElement("strong");
    valueElement.textContent = value;
    element.append(labelElement, valueElement);
    return element;
  }

  function field(
    label: string,
    placeholder: string,
    value: string,
    multiline = false
  ): {
    wrapper: HTMLElement;
    input: HTMLInputElement | HTMLTextAreaElement;
  } {
    const wrapper = document.createElement("div");
    wrapper.className = "mime-field";
    const labelElement = document.createElement("label");
    labelElement.textContent = label;
    const input = multiline
      ? document.createElement("textarea")
      : document.createElement("input");
    input.className = multiline ? "mime-textarea" : "mime-input";
    if (multiline) input.style.minHeight = "130px";
    input.placeholder = placeholder;
    input.value = value;
    wrapper.append(labelElement, input);
    return { wrapper, input };
  }

  function newNote(): StoredNote {
    return {
      id: crypto.randomUUID(),
      title: "",
      body: "",
      updatedAt: Date.now()
    };
  }

  function removeElement(id: string): void {
    shadow.getElementById(id)?.remove();
  }

  function formatDuration(milliseconds: number): string {
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const tenths = Math.floor((milliseconds % 1000) / 100);
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
      2,
      "0"
    )}.${tenths}`;
  }

  function weatherDescription(code: number): string {
    if (code === 0) return "Clear sky";
    if (code <= 3) return "Partly cloudy";
    if (code === 45 || code === 48) return "Foggy";
    if (code <= 57) return "Drizzle";
    if (code <= 67) return "Rain";
    if (code <= 77) return "Snow";
    if (code <= 82) return "Rain showers";
    if (code <= 86) return "Snow showers";
    if (code >= 95) return "Thunderstorms";
    return "Current conditions";
  }

  function weatherIcon(code: number, isDay: boolean): string {
    if (code === 0) return isDay ? "☀️" : "🌙";
    if (code <= 3) return "⛅";
    if (code <= 48) return "🌫️";
    if (code <= 67) return "🌧️";
    if (code <= 77) return "❄️";
    if (code <= 86) return "🌦️";
    return "⛈️";
  }

  async function getSettings(): Promise<MimeSettings> {
    const { mimeSettings } = await chrome.storage.sync.get("mimeSettings");
    const defaults: MimeSettings = {
      onboardingComplete: false,
      clockFormat: "12h",
      defaultTimeView: "clock",
      timerMinutes: 5,
      weatherLocation: null,
      calendarTarget: "mime",
      screenshotPreview: true,
      allSitesEnabled: false,
      gestureHoldMs: 700,
      gestureCooldownMs: 2500,
      diagnosticsEnabled: false
    };
    return { ...defaults, ...(mimeSettings as Partial<MimeSettings>) };
  }

  function startOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  function toDateKey(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function fromDateKey(key: string): Date {
    const [year = 1970, month = 1, day = 1] = key
      .split("-")
      .map(Number);
    return new Date(year, month - 1, day);
  }
})();
