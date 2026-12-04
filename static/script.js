import { isDemo, service } from "./api.js";

const $ = selector => document.querySelector(selector);
const view = $("#view");
const dialog = $("#dialog");
const dialogBody = $("#dialog-body");
const labels = { dashboard: "Dashboard", library: "My library", catalog: "Browse games", sessions: "Sessions" };
const date = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
let data;
let query = "";
let genre = "";
let sessionGame = "";
let busy = false;
let activePage;

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function duration(value) {
  const minutes = Number(value) || 0;
  const hours = Math.floor(minutes / 60);
  return hours ? hours + "h " + (minutes % 60) + "m" : minutes + "m";
}

function formattedDate(seconds) {
  return seconds == null ? "—" : date.format(new Date(seconds * 1000));
}

function game(id) {
  return data.catalog.find(entry => entry.game_id === id);
}

function owned(id) {
  return data.library.find(entry => entry.game_id === id);
}

function orderedSessions() {
  return [...data.sessions].sort((a, b) => b.start_time - a.start_time);
}

function heading(title, description, action = "") {
  return '<header class="page-heading"><div><h1>' + title + '</h1><p>' + description + '</p></div>' + action + '</header>';
}

function empty(title, details, action = "") {
  return '<div class="empty"><strong>' + title + '</strong><p>' + details + '</p>' + action + '</div>';
}

function tile(entry) {
  const libraryEntry = owned(entry.game_id);
  const tint = Number(entry.game_id) % 4;
  const developers = (entry.developers ?? []).map(developer => developer.developer_name).join(", ");
  return '<article class="game-card"><button class="cover tone-' + tint + '" data-action="details" data-id="' + entry.game_id +
    '" aria-label="View ' + escape(entry.title) + '"><span aria-hidden="true">✦</span></button><div class="game-info">' +
    '<h3><button class="title-button" data-action="details" data-id="' + entry.game_id + '">' + escape(entry.title) + '</button></h3>' +
    '<p>' + escape(developers || "Unknown developer") + '</p><div class="game-footer"><span class="tag">' + escape(entry.genre || "Uncategorized") +
    '</span>' + (libraryEntry ? '<span>' + duration(libraryEntry.minutes_played) + ' played</span>' :
      '<button class="secondary small" data-action="add" data-id="' + entry.game_id + '">Add to library</button>') + '</div></div></article>';
}

function gameGrid(entries, message) {
  return entries.length ? '<div class="game-grid">' + entries.map(tile).join("") + '</div>' : message;
}

function activity(entries, actions = false) {
  if (!entries.length) return empty("No sessions to show", "Log a session to start tracking your playtime.");
  return '<div class="activity">' + entries.map(session => {
    const entry = game(session.game_id);
    return '<div class="activity-row"><div class="activity-game"><span class="activity-icon" aria-hidden="true">◷</span><div>' +
      '<strong>' + escape(entry?.title || "Unknown game") + '</strong><span>' + formattedDate(session.start_time) +
      '</span></div></div><span class="duration">' + duration(session.minutes_played) + '</span>' + (actions ?
        '<div class="row-actions"><button class="secondary small" data-action="edit" data-id="' + session.session_id +
        '">Edit</button><button class="text-button danger" data-action="delete" data-id="' + session.session_id +
        '">Delete</button></div>' : "") + '</div>';
  }).join("") + '</div>';
}

function dashboard() {
  const sessions = orderedSessions();
  const total = data.library.reduce((sum, entry) => sum + Number(entry.minutes_played), 0);
  const games = [...data.library].sort((a, b) => (b.last_played ?? 0) - (a.last_played ?? 0))
    .slice(0, 3).map(entry => game(entry.game_id)).filter(Boolean);
  return '<section class="hero"><div><span class="hero-kicker">YOUR GAMING ACTIVITY</span><h1>Welcome back,<br>' +
    escape(data.user.username) + '.</h1><p>Keep track of your games and the time you spend playing.</p>' +
    '<button class="primary" data-action="log">+ Log a session</button></div><div class="hero-art" aria-hidden="true"><i></i><b>✦</b></div></section>' +
    '<section class="stats" aria-label="Gaming statistics">' +
    [['▤', data.library.length, "Games in library"], ['◷', duration(total), "Library playtime"], ['◫', sessions.length, "Sessions logged"]]
      .map(([icon, value, label]) => '<div class="stat"><span class="stat-icon" aria-hidden="true">' + icon +
        '</span><div><strong>' + value + '</strong><span>' + label + '</span></div></div>').join("") + '</section>' +
    '<section class="section"><div class="section-heading"><h2>My library</h2><a href="#library">View library</a></div>' +
    gameGrid(games, empty("Your library is empty", "Add a game from the catalog to get started.", '<a href="#catalog">Browse games</a>')) +
    '</section><section class="section"><div class="section-heading"><h2>Recent sessions</h2><a href="#sessions">View sessions</a></div>' +
    activity(sessions.slice(0, 4)) + '</section>';
}

function gamesPage(libraryOnly) {
  const entries = libraryOnly ? data.catalog.filter(entry => owned(entry.game_id)) : data.catalog;
  const genres = [...new Set(entries.map(entry => entry.genre).filter(Boolean))].sort();
  return heading(libraryOnly ? "My library" : "Browse games", libraryOnly ? "Manage your collection and see your playtime." :
    "Search the catalog by title or developer and add games to your library.",
    libraryOnly ? '<a class="primary" href="#catalog">Browse games</a>' : "") +
    '<div class="filters"><label>Search games<input id="game-search" type="search" placeholder="Title or developer" value="' +
    escape(query) + '"></label><label>Genre<select id="genre"><option value="">All genres</option>' +
    genres.map(option => '<option' + (option === genre ? " selected" : "") + '>' + escape(option) + '</option>').join("") +
    '</select></label></div><p class="results-count" id="results-count" aria-live="polite"></p><div id="game-results"></div>';
}

function filterGames() {
  const term = query.trim().toLowerCase();
  const entries = data.catalog.filter(entry => {
    const developers = (entry.developers ?? []).map(developer => developer.developer_name).join(" ");
    return (activePage !== "library" || owned(entry.game_id)) &&
      (!genre || entry.genre === genre) && (entry.title + " " + developers).toLowerCase().includes(term);
  });
  $("#results-count").textContent = entries.length + (entries.length === 1 ? " game" : " games");
  const message = query || genre ? empty("No matching games", "Try a different search or genre.") :
    activePage === "library" ? empty("Your library is empty", "Add a game from the catalog to get started.", '<a href="#catalog">Browse games</a>') :
      empty("The catalog is empty", "Games will appear here when they are available.");
  $("#game-results").innerHTML = gameGrid(entries, message);
}

function gameOptions(entries, selected) {
  return entries.map(entry => '<option value="' + entry.game_id + '"' + (entry.game_id === Number(selected) ? " selected" : "") +
    '>' + escape(entry.title) + '</option>').join("");
}

function sessionsPage() {
  const entries = orderedSessions();
  const games = data.catalog.filter(entry => entries.some(session => session.game_id === entry.game_id));
  return heading("Sessions", "Review, edit, or delete your recorded play sessions.", '<button class="primary" data-action="log">+ Log a session</button>') +
    '<div class="filters"><label>Game<select id="session-filter"><option value="">All games</option>' +
    gameOptions(games, sessionGame) + '</select></label></div><div id="session-results"></div>';
}

function filterSessions() {
  $("#session-results").innerHTML = activity(orderedSessions().filter(session => !sessionGame || session.game_id === Number(sessionGame)), true);
}

function render() {
  if (!data) return;
  const requested = location.hash.slice(1);
  const page = Object.hasOwn(labels, requested) ? requested : "dashboard";
  if (page !== activePage) {
    query = genre = sessionGame = "";
    if (dialog.open) dialog.close();
  }
  const availableGames = data.catalog.filter(entry => page !== "library" || owned(entry.game_id));
  if (genre && !availableGames.some(entry => entry.genre === genre)) genre = "";
  if (sessionGame && !data.sessions.some(session => session.game_id === Number(sessionGame))) sessionGame = "";
  activePage = page;
  $("#breadcrumb").textContent = labels[page];
  document.title = labels[page] + " · Game Tracker";
  document.querySelectorAll("nav a").forEach(link => {
    if (link.hash === "#" + page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  view.innerHTML = page === "dashboard" ? dashboard() : page === "sessions" ? sessionsPage() : gamesPage(page === "library");
  if (page === "catalog" || page === "library") filterGames();
  if (page === "sessions") filterSessions();
}

function showDialog(title, html) {
  $("#dialog-title").textContent = title;
  $("#dialog-error").hidden = true;
  dialogBody.innerHTML = html;
  if (!dialog.open) dialog.showModal();
  else dialogBody.querySelector("button, select, input, a")?.focus();
}

function details(id) {
  const entry = game(id);
  if (!entry) return;
  const library = owned(id);
  const developers = entry.developers ?? [];
  const related = data.catalog.filter(other => other.game_id !== id && (other.developers ?? [])
    .some(dev => developers.some(developer => dev.developer_id === developer.developer_id)));
  const developerNames = developers.map(developer => escape(developer.developer_name)).join(", ");
  showDialog(entry.title, '<dl class="details"><div><dt>Genre</dt><dd>' + escape(entry.genre || "Uncategorized") +
    '</dd></div><div><dt>Developers</dt><dd>' + (developerNames || "Unknown") + '</dd></div>' + (library ?
      '<div><dt>Playtime</dt><dd>' + duration(library.minutes_played) + '</dd></div><div><dt>Last played</dt><dd>' +
      formattedDate(library.last_played) + '</dd></div>' : "") + '</dl>' + (related.length ?
      '<h3>More from these developers</h3><ul class="related">' + related.map(other =>
        '<li><button class="text-button" data-action="details" data-id="' + other.game_id + '">' + escape(other.title) + '</button></li>').join("") + '</ul>' : "") +
    (library ? '<h3>Play history</h3>' + activity(orderedSessions().filter(session => session.game_id === id), true) : "") +
    '<div class="dialog-actions">' + (library ?
      '<button class="secondary danger" data-action="remove" data-id="' + id + '">Remove from library</button>' +
      '<button class="primary" data-action="log" data-id="' + id + '">Log a session</button>' :
      '<button class="primary" data-action="add" data-id="' + id + '">Add to library</button>') + '</div>');
}

function localTime(seconds) {
  if (seconds == null) return "";
  const time = new Date(seconds * 1000);
  const shifted = new Date(time.getTime() - time.getTimezoneOffset() * 60000);
  const iso = shifted.toISOString();
  return iso.slice(0, seconds % 60 ? 19 : 16);
}

function sessionForm(id, session) {
  const entries = data.catalog.filter(entry => owned(entry.game_id) || entry.game_id === session?.game_id);
  if (!entries.length) {
    showDialog("Log a session", empty("Add a game first", "Choose a game from the catalog to track a session.", '<a href="#catalog" data-action="close">Browse games</a>'));
    return;
  }
  const now = Math.floor(Date.now() / 60000) * 60;
  showDialog(session ? "Edit session" : "Log a session",
    '<form id="session-form" data-id="' + (session?.session_id ?? "") + '"><label>Game<select name="game_id" required>' +
    (session && !owned(session.game_id) ? gameOptions(entries.filter(entry => entry.game_id === session.game_id), id) : gameOptions(entries, id)) +
    '</select></label><div class="time-fields"><label>Start time<input required name="start_time" type="datetime-local" step="1" value="' +
    localTime(session ? session.start_time : now - 3600) + '"></label><label>End time<input required name="stop_time" type="datetime-local" step="1" value="' +
    localTime(session ? session.stop_time : now) + '"></label></div><p>Times use your device’s time zone.</p>' +
    '<div class="dialog-actions"><button class="secondary" type="button" data-action="close">Cancel</button>' +
    '<button class="primary">Save session</button></div></form>');
}

function confirmAction(action, id) {
  const isRemoval = action === "confirm-remove";
  const entry = isRemoval ? game(id) : game(data.sessions.find(session => session.session_id === id)?.game_id);
  showDialog(isRemoval ? "Remove from library?" : "Delete session?", '<p>' + (isRemoval ?
    escape(entry?.title) + ' will be removed from your library. You can still see its sessions in the session history.' :
    'Delete this play session' + (entry ? ' for ' + escape(entry.title) : '') + '? The recorded playtime will be updated.') +
    '</p><div class="dialog-actions"><button class="secondary" data-action="close">Cancel</button>' +
    '<button class="primary destructive" data-action="' + action + '" data-id="' + id + '">' +
    (isRemoval ? "Remove game" : "Delete session") + '</button></div>');
}

function showError(error, target = $("#error")) {
  target.textContent = error.message || "Please try again.";
  target.hidden = false;
}

function handleError(error) {
  if (error.status === 401) location.replace("login.html");
  else showError(error, dialog.open ? $("#dialog-error") : $("#error"));
}

async function mutate(button, operation, message) {
  if (busy) return;
  busy = true;
  button.disabled = true;
  $("#error").hidden = $("#dialog-error").hidden = true;
  try {
    await operation();
    if (dialog.open) dialog.close();
    await load(message);
  } catch (error) {
    handleError(error);
  } finally {
    button.disabled = false;
    busy = false;
  }
}

async function load(message = "") {
  $("#status").textContent = "Loading Game Tracker…";
  $("#error").hidden = true;
  try {
    data = await service.load();
    $("#account").hidden = false;
    $("#username").textContent = data.user.username;
    $("#avatar").textContent = data.user.username.charAt(0).toUpperCase();
    render();
    $("#status").textContent = message;
  } catch (error) {
    $("#status").textContent = "";
    handleError(error);
    view.innerHTML = '<button class="secondary" data-action="retry">Reload workspace</button>';
  }
}

$("#mode").hidden = !isDemo;
$("#sign-out").addEventListener("click", async event => {
  if (busy) return;
  busy = true;
  event.currentTarget.disabled = true;
  try {
    await service.signOut();
    location.replace("login.html");
  } catch (error) {
    busy = false;
    $("#sign-out").disabled = false;
    handleError(error);
  }
});
$("#close-dialog").addEventListener("click", () => { if (!busy) dialog.close(); });
dialog.addEventListener("cancel", event => { if (busy) event.preventDefault(); });
window.addEventListener("hashchange", render);
view.addEventListener("input", event => {
  if (event.target.id === "game-search") {
    query = event.target.value;
    filterGames();
  }
});
view.addEventListener("change", event => {
  if (event.target.id === "genre") {
    genre = event.target.value;
    filterGames();
  }
  if (event.target.id === "session-filter") {
    sessionGame = event.target.value;
    filterSessions();
  }
});

document.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button || busy) return;
  const id = Number(button.dataset.id);
  switch (button.dataset.action) {
    case "retry": load(); break;
    case "close": dialog.close(); break;
    case "details": details(id); break;
    case "log": sessionForm(id); break;
    case "edit": {
      const session = data.sessions.find(entry => entry.session_id === id);
      if (session) sessionForm(session.game_id, session);
      break;
    }
    case "add": mutate(button, () => service.updateLibrary(id, true), "Game added to your library."); break;
    case "remove": confirmAction("confirm-remove", id); break;
    case "delete": confirmAction("confirm-delete", id); break;
    case "confirm-remove": mutate(button, () => service.updateLibrary(id, false), "Game removed from your library."); break;
    case "confirm-delete": mutate(button, () => service.deleteSession(id), "Session deleted."); break;
  }
});

dialog.addEventListener("submit", event => {
  event.preventDefault();
  const form = event.target;
  const fields = new FormData(form);
  const localSeconds = name => new Date(fields.get(name)).getTime() / 1000;
  const start_time = localSeconds("start_time");
  const stop_time = localSeconds("stop_time");
  if (!Number.isSafeInteger(start_time) || !Number.isSafeInteger(stop_time) || start_time < 0 || stop_time - start_time < 60) {
    showError(new Error("Enter valid dates at least one minute apart."), $("#dialog-error"));
    return;
  }
  mutate(form.querySelector('button.primary'), () => service.saveSession({
    game_id: Number(fields.get("game_id")), start_time, stop_time
  }, Number(form.dataset.id)), "Session saved.");
});

load();
