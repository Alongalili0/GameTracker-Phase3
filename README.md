# Game Tracker

CSE 412, Group 32. Game Tracker lets you manage a game library, find games by title or developer, and track how much time you spend playing.

## Run the demo

From the GameTracker folder, run:

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Open http://127.0.0.1:8000/templates/login.html and click **Enter demo**. Try adding a game from **Browse games**, logging a session, and editing or deleting it under **Sessions**. You can see the updated playtime on the dashboard. Removing a game from your library keeps its session history.

The demo saves changes in your browser.

## Run with PostgreSQL

Create an empty database in PostgreSQL. From the GameTracker folder, run:

```powershell
python -m pip install -r requirements.txt
$env:DATABASE_URL = "postgresql://USER:PASSWORD@127.0.0.1:5432/game_tracker"
$env:SECRET_KEY = python -c "import secrets; print(secrets.token_hex(32))"
python -m flask --app app init-db --sample-games
python -m flask --app app run
```

Replace the example connection string with your database details. Run `init-db` once on an empty database. The `--sample-games` flag adds six games to browse. If your database already has the tables, skip initialization.

Open http://127.0.0.1:5000 and create an account. Set `COOKIE_SECURE=1` if serving the app over HTTPS.

## API

The Flask app serves the frontend and API together. The frontend calls these routes through `static/api.js`.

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

Use numbers for IDs, minutes, and Unix timestamps in seconds. Unknown timestamps can be `null`. The backend handles password hashing, request protection, user access, and playtime updates. The demo rounds elapsed time down to whole minutes.
