# Game Tracker

CSE 412, Group 32. Game Tracker lets you manage a game library, find games by title or developer, and track how much time you spend playing.

## Run the demo

From the GameTracker folder, run:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/templates/login.html and click **Enter demo**. Try adding a game from **Browse games**, logging a session, and editing or deleting it under **Sessions**. You can see the updated playtime on the dashboard. Removing a game from your library keeps its session history.

The demo saves changes in your browser.

## Connect the backend

Serve the frontend and API from the same origin. Set the `game-tracker-api` meta tag to `/api` in both HTML templates. The frontend calls these routes through `static/api.js`.

| Method | Route | JSON body |
| --- | --- | --- |
| POST | /api/auth/register | username, email, password |
| POST | /api/auth/login | email, password |
| POST | /api/auth/logout | |
| GET | /api/workspace | |
| PUT | /api/library/:gameId | |
| DELETE | /api/library/:gameId | |
| POST | /api/sessions | game_id, start_time, stop_time |
| PATCH | /api/sessions/:sessionId | game_id, start_time, stop_time |
| DELETE | /api/sessions/:sessionId | |

Return `204` for successful writes. Login and registration set a session cookie, and logout clears it. Return `401` if the user needs to sign in and send errors as JSON with a `message` field.

Example response from `GET /api/workspace`:

```json
{
  "user": { "user_id": 1, "username": "Player" },
  "catalog": [
    {
      "game_id": 106,
      "title": "Hollow Knight",
      "genre": "Metroidvania",
      "developers": [{ "developer_id": 4, "developer_name": "Team Cherry" }]
    }
  ],
  "library": [{ "game_id": 106, "minutes_played": 60, "last_played": 1793966400 }],
  "sessions": [
    {
      "session_id": 1,
      "game_id": 106,
      "start_time": 1793962800,
      "stop_time": 1793966400,
      "minutes_played": 60
    }
  ]
}
```

Use numbers for IDs, minutes, and Unix timestamps in seconds. Unknown timestamps can be `null`. The backend handles password hashing, request protection, user access, and playtime updates. The demo rounds elapsed time down to whole minutes.

`database.sql` was reconstructed from the Phase 2 report. Check it against the team's PostgreSQL schema before using it. The Phase 3 video needs to show queries and changes against the connected database.
