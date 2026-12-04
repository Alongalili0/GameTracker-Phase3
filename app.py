import os
from pathlib import Path
import secrets
import time

import click
from flask import Flask, g, jsonify, redirect, request, session, url_for
import psycopg2
from psycopg2.errors import UniqueViolation
from psycopg2.extras import RealDictCursor
from werkzeug.security import check_password_hash, generate_password_hash


app = Flask(__name__)
app.config.update(
    SECRET_KEY=os.environ.get("SECRET_KEY") or secrets.token_hex(32),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE") == "1",
    MAX_CONTENT_LENGTH=16_384,
)
root = Path(__file__).resolve().parent


def database():
    if "db" not in g:
        url = os.environ.get("DATABASE_URL")
        if not url:
            raise psycopg2.OperationalError("DATABASE_URL is missing.")
        g.db = psycopg2.connect(url, connect_timeout=5)
    return g.db


@app.teardown_appcontext
def close_database(error):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def fail(message, status):
    return jsonify(message=message), status


@app.errorhandler(psycopg2.OperationalError)
def database_unavailable(error):
    app.logger.error("Could not connect to PostgreSQL.")
    return fail("The database is unavailable.", 503)


@app.errorhandler(psycopg2.DatabaseError)
def database_error(error):
    app.logger.error("A PostgreSQL operation failed (%s).", error.pgcode)
    return fail("The database could not complete the request.", 500)


@app.errorhandler(413)
def request_too_large(error):
    return fail("The request is too large.", 413)


@app.before_request
def check_api_request():
    if not request.path.startswith("/api/"):
        return None
    if request.method in ("POST", "PUT", "PATCH", "DELETE"):
        if request.headers.get("Origin") != request.host_url.rstrip("/"):
            return fail("Requests must come from Game Tracker.", 403)
    if request.endpoint not in ("register", "login", "logout") and not session.get("user_id"):
        return fail("Sign in to continue.", 401)
    return None


@app.after_request
def disable_api_cache(response):
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


def page(name):
    html = (root / "templates" / name).read_text(encoding="utf-8-sig")
    if not os.environ.get("DATABASE_URL"):
        return html
    return html.replace(
        '<meta name="game-tracker-api" content="">',
        '<meta name="game-tracker-api" content="/api">',
    )


@app.get("/")
def home():
    return redirect(url_for("index"))


@app.get("/templates/index.html")
def index():
    return page("index.html")


@app.get("/templates/login.html")
def sign_in_page():
    return page("login.html")


def json_fields():
    fields = request.get_json(silent=True)
    return fields if isinstance(fields, dict) else {}


def credentials(fields):
    email = fields.get("email")
    password = fields.get("password")
    if not isinstance(email, str) or not isinstance(password, str):
        return None, None
    return email.strip().lower(), password


def sign_in(user_id):
    session.clear()
    session["user_id"] = user_id
    return "", 204


@app.post("/api/auth/register")
def register():
    fields = json_fields()
    email, password = credentials(fields)
    username = fields.get("username")
    if not isinstance(username, str) or not username.strip() or len(username.strip()) > 100:
        return fail("Enter a username up to 100 characters.", 400)
    if not email or len(email) > 255 or email.count("@") != 1 or any(c.isspace() for c in email):
        return fail("Enter a valid email address.", 400)
    local_part, domain = email.split("@")
    if not local_part or not domain:
        return fail("Enter a valid email address.", 400)
    if not 8 <= len(password) <= 128:
        return fail("Use a password between 8 and 128 characters.", 400)
    if "\x00" in username or "\x00" in email:
        return fail("Enter a valid username and email address.", 400)

    password_hash = generate_password_hash(password)
    db = database()
    try:
        with db, db.cursor() as cursor:
            cursor.execute(
                """
                INSERT INTO users (username, email, password, creation_time)
                VALUES (%s, %s, %s, %s)
                RETURNING user_id
                """,
                (username.strip(), email, password_hash, int(time.time())),
            )
            user_id = cursor.fetchone()[0]
    except UniqueViolation:
        return fail("That username or email is already in use.", 409)
    return sign_in(user_id)


@app.post("/api/auth/login")
def login():
    email, password = credentials(json_fields())
    if not email or len(email) > 255 or "\x00" in email or not password or len(password) > 128:
        return fail("Incorrect email or password.", 401)

    db = database()
    with db, db.cursor() as cursor:
        cursor.execute("SELECT user_id, password FROM users WHERE email = %s", (email,))
        user = cursor.fetchone()
    if user is None or not check_password_hash(user[1], password):
        return fail("Incorrect email or password.", 401)
    return sign_in(user[0])


@app.post("/api/auth/logout")
def logout():
    session.clear()
    return "", 204


@app.get("/api/workspace")
def workspace():
    user_id = session["user_id"]
    db = database()
    with db, db.cursor(cursor_factory=RealDictCursor) as cursor:
        cursor.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        cursor.execute("SELECT user_id, username FROM users WHERE user_id = %s", (user_id,))
        user = cursor.fetchone()
        if user is None:
            session.clear()
            return fail("Sign in to continue.", 401)

        cursor.execute("SELECT game_id, title, genre FROM game ORDER BY title, game_id")
        catalog = cursor.fetchall()
        cursor.execute(
            """
            SELECT game_developer.game_id, developer.developer_id, developer.developer_name
            FROM game_developer
            JOIN developer ON developer.developer_id = game_developer.developer_id
            ORDER BY developer.developer_name, developer.developer_id
            """
        )
        developers = {}
        for row in cursor.fetchall():
            game_id = row.pop("game_id")
            developers.setdefault(game_id, []).append(row)
        for game in catalog:
            game["developers"] = developers.get(game["game_id"], [])

        cursor.execute(
            "SELECT game_id, minutes_played, last_played FROM user_game WHERE user_id = %s",
            (user_id,),
        )
        library = cursor.fetchall()
        cursor.execute(
            """
            SELECT session_id, game_id, start_time, stop_time, minutes_played
            FROM game_session WHERE user_id = %s
            ORDER BY start_time DESC, session_id DESC
            """,
            (user_id,),
        )
        sessions = cursor.fetchall()

    return jsonify(user=user, catalog=catalog, library=library, sessions=sessions)


def lock_user(cursor, user_id):
    cursor.execute("SELECT user_id FROM users WHERE user_id = %s FOR UPDATE", (user_id,))
    if cursor.fetchone() is not None:
        return True
    session.clear()
    return False


def update_playtime(cursor, user_id, game_id):
    cursor.execute(
        """
        SELECT COALESCE(SUM(minutes_played), 0), MAX(COALESCE(stop_time, start_time))
        FROM game_session WHERE user_id = %s AND game_id = %s
        """,
        (user_id, game_id),
    )
    minutes, last_played = cursor.fetchone()
    cursor.execute(
        """
        UPDATE user_game SET minutes_played = %s, last_played = %s
        WHERE user_id = %s AND game_id = %s
        """,
        (minutes, last_played, user_id, game_id),
    )


def valid_id(value):
    return type(value) is int and 1 <= value <= 2_147_483_647


@app.put("/api/library/<int:game_id>")
@app.delete("/api/library/<int:game_id>")
def change_library(game_id):
    if not valid_id(game_id):
        return fail("Game not found.", 404)

    user_id = session["user_id"]
    db = database()
    with db, db.cursor() as cursor:
        if not lock_user(cursor, user_id):
            return fail("Sign in to continue.", 401)

        if request.method == "DELETE":
            cursor.execute(
                "DELETE FROM user_game WHERE user_id = %s AND game_id = %s",
                (user_id, game_id),
            )
            return "", 204

        cursor.execute("SELECT game_id FROM game WHERE game_id = %s FOR KEY SHARE", (game_id,))
        if cursor.fetchone() is None:
            return fail("Game not found.", 404)
        cursor.execute(
            """
            INSERT INTO user_game (user_id, game_id, purchase_time)
            VALUES (%s, %s, %s)
            ON CONFLICT (user_id, game_id) DO NOTHING
            """,
            (user_id, game_id, int(time.time())),
        )
        if cursor.rowcount:
            update_playtime(cursor, user_id, game_id)
    return "", 204


def session_data():
    fields = json_fields()
    game_id = fields.get("game_id")
    start = fields.get("start_time")
    end = fields.get("stop_time")
    if not valid_id(game_id) or type(start) is not int or type(end) is not int:
        return None
    if not 0 <= start < end <= 253_402_300_799 or end - start < 60:
        return None
    return game_id, start, end


@app.post("/api/sessions")
@app.patch("/api/sessions/<int:session_id>")
def save_session(session_id=None):
    if session_id is not None and not valid_id(session_id):
        return fail("Session not found.", 404)
    fields = session_data()
    if fields is None:
        return fail("Choose a game and times at least one minute apart.", 400)

    game_id, start, end = fields
    minutes = (end - start) // 60
    user_id = session["user_id"]
    previous_game = None
    db = database()
    with db, db.cursor() as cursor:
        if not lock_user(cursor, user_id):
            return fail("Sign in to continue.", 401)

        if session_id is not None:
            cursor.execute(
                "SELECT game_id FROM game_session WHERE user_id = %s AND session_id = %s",
                (user_id, session_id),
            )
            previous = cursor.fetchone()
            if previous is None:
                return fail("Session not found.", 404)
            previous_game = previous[0]

        if previous_game != game_id:
            cursor.execute(
                "SELECT game_id FROM user_game WHERE user_id = %s AND game_id = %s",
                (user_id, game_id),
            )
            if cursor.fetchone() is None:
                return fail("Add the game to your library first.", 409)

        if session_id is None:
            cursor.execute(
                """
                INSERT INTO game_session (user_id, game_id, start_time, stop_time, minutes_played)
                VALUES (%s, %s, %s, %s, %s)
                """,
                (user_id, game_id, start, end, minutes),
            )
        else:
            cursor.execute(
                """
                UPDATE game_session
                SET game_id = %s, start_time = %s, stop_time = %s, minutes_played = %s
                WHERE user_id = %s AND session_id = %s
                """,
                (game_id, start, end, minutes, user_id, session_id),
            )

        update_playtime(cursor, user_id, game_id)
        if previous_game is not None and previous_game != game_id:
            update_playtime(cursor, user_id, previous_game)
    return "", 204


@app.delete("/api/sessions/<int:session_id>")
def delete_session(session_id):
    if not valid_id(session_id):
        return fail("Session not found.", 404)

    user_id = session["user_id"]
    db = database()
    with db, db.cursor() as cursor:
        if not lock_user(cursor, user_id):
            return fail("Sign in to continue.", 401)
        cursor.execute(
            "DELETE FROM game_session WHERE user_id = %s AND session_id = %s RETURNING game_id",
            (user_id, session_id),
        )
        deleted = cursor.fetchone()
        if deleted is None:
            return fail("Session not found.", 404)
        update_playtime(cursor, user_id, deleted[0])
    return "", 204


@app.cli.command("init-db")
@click.option("--sample-games", is_flag=True)
def init_db(sample_games):
    db = database()
    with db, db.cursor() as cursor:
        cursor.execute((root / "database.sql").read_text(encoding="utf-8-sig"))
        if sample_games:
            cursor.execute((root / "sample_games.sql").read_text(encoding="utf-8-sig"))
    click.echo("Database initialized.")


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=80)
