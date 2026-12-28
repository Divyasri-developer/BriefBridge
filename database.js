
const Database = require("better-sqlite3");
const path = require("path");

// Create the database
const db = new Database(
    path.join(__dirname, "briefbridge.db")
);

// Create projects table
db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        description TEXT NOT NULL,
        analysis TEXT,
        answers TEXT,
        final_brief TEXT,
        status TEXT DEFAULT 'submitted',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

console.log("BriefBridge database is ready!");

module.exports = db;
