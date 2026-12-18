PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS worlds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  genre TEXT,
  description TEXT,
  rules TEXT DEFAULT '',
  scene_title TEXT DEFAULT '',
  scene_description TEXT DEFAULT '',
  location TEXT DEFAULT '',
  world_time TEXT DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS npcs (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT DEFAULT '',
  personality TEXT DEFAULT '',
  location TEXT DEFAULT '',
  status TEXT DEFAULT '',
  goals TEXT DEFAULT '',
  memory_summary TEXT DEFAULT '',
  updated_at TEXT NOT NULL,
  FOREIGN KEY(world_id) REFERENCES worlds(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL,
  title TEXT DEFAULT '',
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(world_id) REFERENCES worlds(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memories (
  id TEXT PRIMARY KEY,
  world_id TEXT NOT NULL,
  npc_id TEXT,
  category TEXT DEFAULT '经历',
  content TEXT NOT NULL,
  importance INTEGER DEFAULT 3,
  created_at TEXT NOT NULL,
  FOREIGN KEY(world_id) REFERENCES worlds(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_npcs_world ON npcs(world_id);
CREATE INDEX IF NOT EXISTS idx_events_world ON events(world_id);
CREATE INDEX IF NOT EXISTS idx_memories_world ON memories(world_id);
