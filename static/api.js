const apiBase = document.querySelector('meta[name="game-tracker-api"]').content.trim().replace(/\/$/, "");
export const isDemo = !apiBase;
const storageKey = "game-tracker-demo-v1";
const activeKey = "game-tracker-demo-active";
const profile = { user_id: 1, username: "Demo Player" };
const catalog = [
  { game_id: 106, title: "Hollow Knight", genre: "Metroidvania", developers: [{ developer_id: 4, developer_name: "Team Cherry" }] },
  { game_id: 107, title: "Terraria", genre: "Sandbox", developers: [{ developer_id: 5, developer_name: "Re-Logic" }] },
  { game_id: 108, title: "Celeste", genre: "Platformer", developers: [{ developer_id: 6, developer_name: "Maddy Makes Games" }] },
  { game_id: 109, title: "Hades", genre: "Action roguelike", developers: [{ developer_id: 7, developer_name: "Supergiant Games" }] },
  { game_id: 110, title: "Transistor", genre: "Action RPG", developers: [{ developer_id: 7, developer_name: "Supergiant Games" }] },
  { game_id: 111, title: "Stardew Valley", genre: "Simulation", developers: [{ developer_id: 8, developer_name: "ConcernedApe" }] }
];

function seed() {
  const now = Math.floor(Date.now() / 1000);
  const sessions = [[106, 135, 1], [107, 90, 2], [108, 55, 3], [106, 180, 6], [107, 240, 10]]
    .map(([game_id, minutes_played, days], i) => {
      const stop_time = now - days * 86400;
      return { session_id: i + 1, game_id, minutes_played, stop_time, start_time: stop_time - minutes_played * 60 };
    });
  return {
    library: [106, 107, 108, 109].map(game_id => ({ game_id })),
    sessions,
    nextSessionId: sessions.length + 1
  };
}

function readDemo() {
  const saved = localStorage.getItem(storageKey);
  return saved ? JSON.parse(saved) : seed();
}

function saveDemo(data) {
  localStorage.setItem(storageKey, JSON.stringify(data));
}

function demoState() {
  const { library, sessions } = readDemo();
  return {
    user: profile,
    catalog,
    sessions,
    library: library.map(entry => {
      const history = sessions.filter(session => session.game_id === entry.game_id);
      return {
        ...entry,
        minutes_played: history.reduce((total, session) => total + session.minutes_played, 0),
        last_played: history.reduce((latest, session) => Math.max(latest, session.stop_time ?? session.start_time), 0) || null
      };
    })
  };
}

async function request(path, method = "GET", body) {
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(apiBase + path, {
    method, credentials: "same-origin", headers, cache: "no-store",
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null) {
    throw Object.assign(new Error(data?.message || "The server could not complete the request."), { status: response.status });
  }
  return data;
}

export const service = {
  signIn(credentials, register) {
    return request(register ? "/auth/register" : "/auth/login", "POST", credentials);
  },
  enterDemo() {
    saveDemo(readDemo());
    sessionStorage.setItem(activeKey, "true");
  },
  async signOut() {
    if (!isDemo) return request("/auth/logout", "POST");
    sessionStorage.removeItem(activeKey);
  },
  async load() {
    if (!isDemo) return request("/workspace");
    if (!sessionStorage.getItem(activeKey)) throw Object.assign(new Error("Sign in to continue."), { status: 401 });
    return demoState();
  },
  async updateLibrary(gameId, add) {
    if (!isDemo) return request("/library/" + gameId, add ? "PUT" : "DELETE");
    const data = readDemo();
    data.library = data.library.filter(entry => entry.game_id !== gameId);
    if (add) data.library.push({ game_id: gameId });
    saveDemo(data);
  },
  async saveSession(session, id) {
    if (!isDemo) return request(id ? "/sessions/" + id : "/sessions", id ? "PATCH" : "POST", session);
    const data = readDemo();
    if (!data.library.some(entry => entry.game_id === session.game_id) && !data.sessions.some(entry => entry.session_id === id && entry.game_id === session.game_id)) throw new Error("Add the game to your library first.");
    if (id && !data.sessions.some(entry => entry.session_id === id)) throw new Error("This session no longer exists.");
    const minutes_played = Math.floor((session.stop_time - session.start_time) / 60);
    if (!Number.isSafeInteger(minutes_played) || minutes_played < 1) throw new Error("A session must last at least one minute.");
    data.sessions = data.sessions.filter(entry => entry.session_id !== id);
    data.sessions.push({ ...session, session_id: id || data.nextSessionId++, minutes_played });
    saveDemo(data);
  },
  async deleteSession(id) {
    if (!isDemo) return request("/sessions/" + id, "DELETE");
    const data = readDemo();
    data.sessions = data.sessions.filter(entry => entry.session_id !== id);
    saveDemo(data);
  }
};

