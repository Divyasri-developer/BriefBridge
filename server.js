
const express = require("express");
const path = require("path");
const db = require("./database");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// Health check API
app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "BriefBridge backend is running!"
    });
});

// Home page
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// Submit a new project
app.post("/api/projects", (req, res) => {
    try {
        const { title, category, description } = req.body;

        // Validate input
        if (
            typeof title !== "string" ||
            typeof category !== "string" ||
            typeof description !== "string" ||
            !title.trim() ||
            !category.trim() ||
            !description.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please provide a project title, category and description."
            });
        }

        // Save project in SQLite
        const statement = db.prepare(`
            INSERT INTO projects (title, category, description)
            VALUES (?, ?, ?)
        `);

        const result = statement.run(
            title.trim(),
            category.trim(),
            description.trim()
        );

        // Return saved project
        res.status(201).json({
            success: true,
            message: "Project submitted successfully!",
            project: {
                id: result.lastInsertRowid,
                title: title.trim(),
                category: category.trim(),
                description: description.trim()
            }
        });

    } catch (error) {
        console.error("Project submission error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to submit project. Please try again."
        });
    }
});

// Get a particular project
app.get("/api/projects/:id", (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid project ID."
            });
        }

        const project = db.prepare(
            "SELECT * FROM projects WHERE id = ?"
        ).get(id);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        res.json({
            success: true,
            project
        });

    } catch (error) {
        console.error("Project retrieval error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve project."
        });
    }
});

// Save clarification answers and final project brief
app.put("/api/projects/:id/complete", (req, res) => {
    try {
        const id = Number(req.params.id);
        const { answers, finalBrief } = req.body;

        if (
            !Number.isInteger(id) ||
            id <= 0 ||
            !answers ||
            typeof answers !== "object" ||
            Array.isArray(answers) ||
            typeof finalBrief !== "string" ||
            !finalBrief.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid answers and final brief are required."
            });
        }

        const result = db.prepare(`
            UPDATE projects
            SET answers = ?, final_brief = ?, status = 'completed'
            WHERE id = ?
        `).run(
            JSON.stringify(answers),
            finalBrief,
            id
        );

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        res.json({
            success: true,
            message: "Clarification answers and final brief saved successfully!"
        });

    } catch (error) {
        console.error("Saving final brief error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to save final project brief."
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log("-----------------------------------");
    console.log("BriefBridge backend is running!");
    console.log(`Local URL: http://localhost:${PORT}`);
    console.log("-----------------------------------");
});
