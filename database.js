
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
    path.join(__dirname, "briefbridge.db")
);

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        analysis TEXT,
        answers TEXT,
        asked_questions TEXT DEFAULT '[]',
        final_brief TEXT,
        status TEXT DEFAULT 'submitted',
        questions_asked INTEGER DEFAULT 0,
        clarification_complete INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    )
`);

const columns = db.prepare(
    "PRAGMA table_info(projects)"
).all();

if (!columns.some(column => column.name === "questions_asked")) {
    db.exec("ALTER TABLE projects ADD COLUMN questions_asked INTEGER DEFAULT 0");
}

if (!columns.some(column => column.name === "user_id")) {
    db.exec("ALTER TABLE projects ADD COLUMN user_id INTEGER");
}

if (!columns.some(column => column.name === "asked_questions")) {
    db.exec("ALTER TABLE projects ADD COLUMN asked_questions TEXT DEFAULT '[]'");
}

if (!columns.some(column => column.name === "clarification_complete")) {
    db.exec("ALTER TABLE projects ADD COLUMN clarification_complete INTEGER DEFAULT 0");
}

db.exec(`
    CREATE INDEX IF NOT EXISTS idx_projects_user_id
    ON projects(user_id)
`);

console.log("BriefBridge database is ready!");
console.log("Users table is ready!");
console.log("Projects table is ready!");

module.exports = db;
