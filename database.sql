-- Reconstructed from Phase 2 report, Section 1. Not an original database dump.
-- Run only in a new empty development database after confirming schema.
CREATE TABLE users (
 user_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 username VARCHAR(100) NOT NULL UNIQUE,
 email VARCHAR(255) NOT NULL UNIQUE,
 password VARCHAR(255) NOT NULL,
 creation_time BIGINT
);
CREATE TABLE game (
 game_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 title VARCHAR(255) NOT NULL,
 genre VARCHAR(100), creation_time BIGINT
);
CREATE TABLE developer (
 developer_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 developer_name VARCHAR(255) NOT NULL
);
CREATE TABLE user_game (
 user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 game_id INTEGER NOT NULL REFERENCES game(game_id) ON DELETE CASCADE,
 minutes_played BIGINT NOT NULL DEFAULT 0 CHECK (minutes_played >= 0),
 last_played BIGINT, purchase_time BIGINT,
 PRIMARY KEY (user_id, game_id)
);
CREATE TABLE game_developer (
 developer_id INTEGER NOT NULL REFERENCES developer(developer_id) ON DELETE CASCADE,
 game_id INTEGER NOT NULL REFERENCES game(game_id) ON DELETE CASCADE,
 PRIMARY KEY (developer_id, game_id)
);
CREATE TABLE game_session (
 session_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
 game_id INTEGER NOT NULL REFERENCES game(game_id) ON DELETE CASCADE,
 start_time BIGINT NOT NULL, minutes_played BIGINT NOT NULL DEFAULT 0,
 stop_time BIGINT,
 CHECK (stop_time IS NULL OR stop_time > start_time)
);
