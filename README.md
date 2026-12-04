# Game Tracker

Game Tracker is the CSE 412 Group 32 game library and playtime tracker. The frontend is built with HTML, CSS, and JavaScript.

## Run the frontend demo

From the GameTracker directory, run:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/templates/login.html and select **Enter demo**. The sample catalog and session history are browser-local. Signing out closes the demo session. The saved library and sessions remain on the same browser and origin.

To walk through the main frontend flows, open **Browse games**, search for a title or developer, and add a game. Open **My library**, select the game, and log a session. Open **Sessions** to edit the duration by changing the end time or delete the session. Check the dashboard and game details after each change. Removing a game removes ownership while preserving its session history. Adding it again restores that history to its library playtime.

## Backend handoff

The frontend uses one adapter, [static/api.js](static/api.js). Serve both pages from the same origin as the backend, with the current page and static asset paths or equivalent routes. Set the `game-tracker-api` meta value to `/api` in both templates to enable real login and registration forms and switch to HTTP requests.

The following contract is proposed for the backend teammate. It follows the Phase 2 DDL field names. All IDs, durations, and timestamps in JSON are numbers. Timestamps are Unix seconds, and an unknown timestamp can be null. Use JSON with a `message` string for non-success responses. Return 401 for a missing or expired login.

| Method and path relative to API base | Request | Success |
| --- | --- | --- |
| POST /auth/register | JSON with username, email, password | 204 and authenticated session cookie |
| POST /auth/login | JSON with email, password | 204 and authenticated session cookie |
| POST /auth/logout | Empty body | 204 and cleared session cookie |
| GET /workspace | None | 200 and workspace JSON below |
| PUT /library/:gameId | Empty body | 204 after adding the game to the current user's library |
| DELETE /library/:gameId | Empty body | 204 after removing the current user's ownership record |
| POST /sessions | JSON with game_id, start_time, stop_time | 204 after creating the session |
| PATCH /sessions/:sessionId | JSON with game_id, start_time, stop_time | 204 after updating the session |
| DELETE /sessions/:sessionId | Empty body | 204 after deleting the session |

```json
{
  "user": { "user_id": 1, "username": "Example Player" },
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

The backend should validate inputs and scope all library and session operations to the authenticated user. The backend owns password hashing, session cookies, and CSRF protection for mutations. With an Origin-based policy, validate the Origin header on every write and allow only the app's origin. The browser adapter sends request bodies as JSON where present. Use parameterized SQL and update affected playtime totals and last-played times transactionally. The demo derives totals from session history and floors the elapsed time to whole minutes. It requires ownership when logging a new session or moving one to another game. Existing sessions remain editable for their original game after removal. Confirm those semantics before integration.

The bundled `database.sql` reconstructs the Phase 2 report DDL. Confirm it against the team's actual PostgreSQL schema. The coursework in `references/` stays local and is excluded by `.gitignore`. The Phase 3 submission demo requires live database query, insert, update, and delete evidence with the integrated backend.
