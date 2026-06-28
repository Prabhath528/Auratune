-- ============================================================
-- MusiCrate database schema
-- Import this through phpMyAdmin (XAMPP) or:
--   mysql -u root -p < schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS musicrate
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

USE musicrate;

-- ---------------------------------------------------------
-- Users (every account starts as a listener; can become a creator)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  first_name      VARCHAR(100) NOT NULL,
  last_name       VARCHAR(100) NOT NULL,
  email           VARCHAR(255) NOT NULL UNIQUE,
  password_hash   VARCHAR(255) NOT NULL,
  is_creator      TINYINT(1)   NOT NULL DEFAULT 0,
  profile_pic_url VARCHAR(500) NULL,
  cover_pic_url   VARCHAR(500) NULL,
  bio             TEXT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- Creator channel info (created when a listener becomes a creator)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS creator_channels (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT NOT NULL UNIQUE,
  channel_name    VARCHAR(150) NOT NULL,
  description     TEXT NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_channel_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- Tracks
-- weather_type: sunny | cloudy | rainy | snowy | stormy | clear_night | any
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS tracks (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  creator_id       INT NOT NULL,
  title            VARCHAR(200) NOT NULL,
  description      TEXT NULL,
  audio_path       VARCHAR(500) NOT NULL,
  thumbnail_url    VARCHAR(500) NULL,
  weather_type     VARCHAR(30) NOT NULL DEFAULT 'any',
  duration_seconds INT NULL,
  play_count        INT NOT NULL DEFAULT 0,
  created_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_track_creator FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_tracks_weather (weather_type),
  INDEX idx_tracks_title (title)
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- Tags + many-to-many with tracks (used by the search bar)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS tags (
  id    INT AUTO_INCREMENT PRIMARY KEY,
  name  VARCHAR(50) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS track_tags (
  track_id INT NOT NULL,
  tag_id   INT NOT NULL,
  PRIMARY KEY (track_id, tag_id),
  CONSTRAINT fk_tracktag_track FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE,
  CONSTRAINT fk_tracktag_tag FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- Playlists
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS playlists (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  title       VARCHAR(150) NOT NULL,
  description TEXT NULL,
  cover_url   VARCHAR(500) NULL,
  is_public   TINYINT(1) NOT NULL DEFAULT 1,
  created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_playlist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS playlist_tracks (
  playlist_id INT NOT NULL,
  track_id    INT NOT NULL,
  position    INT NOT NULL DEFAULT 0,
  added_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (playlist_id, track_id),
  CONSTRAINT fk_pt_playlist FOREIGN KEY (playlist_id) REFERENCES playlists(id) ON DELETE CASCADE,
  CONSTRAINT fk_pt_track FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- Favorites ("liked" tracks)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS favorites (
  user_id    INT NOT NULL,
  track_id   INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, track_id),
  CONSTRAINT fk_fav_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_fav_track FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------
-- Play history (used for "Recently played" + play counts)
-- ---------------------------------------------------------
CREATE TABLE IF NOT EXISTS play_history (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  track_id   INT NOT NULL,
  played_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ph_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ph_track FOREIGN KEY (track_id) REFERENCES tracks(id) ON DELETE CASCADE,
  INDEX idx_ph_user_time (user_id, played_at)
) ENGINE=InnoDB;
