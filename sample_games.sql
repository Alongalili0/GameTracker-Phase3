WITH sample (title, genre, developer_name) AS (
    VALUES
        ('Hollow Knight', 'Metroidvania', 'Team Cherry'),
        ('Terraria', 'Sandbox', 'Re-Logic'),
        ('Celeste', 'Platformer', 'Maddy Makes Games'),
        ('Hades', 'Action roguelike', 'Supergiant Games'),
        ('Transistor', 'Action RPG', 'Supergiant Games'),
        ('Stardew Valley', 'Simulation', 'ConcernedApe')
),
new_games AS (
    INSERT INTO game (title, genre, creation_time)
    SELECT title, genre, EXTRACT(EPOCH FROM CURRENT_TIMESTAMP)::BIGINT FROM sample
    RETURNING game_id, title
),
new_developers AS (
    INSERT INTO developer (developer_name)
    SELECT DISTINCT developer_name FROM sample
    RETURNING developer_id, developer_name
)
INSERT INTO game_developer (game_id, developer_id)
SELECT new_games.game_id, new_developers.developer_id
FROM sample
JOIN new_games USING (title)
JOIN new_developers USING (developer_name);
