
const express = require("express");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const path = require("path");
const db = require("./database");
const Groq = require("groq-sdk");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5000;
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";

const groq = process.env.GROQ_API_KEY
    ? new Groq({ apiKey: process.env.GROQ_API_KEY })
    : null;

// ==========================================
// MIDDLEWARE
// ==========================================

app.use(express.json({ limit: "1mb" }));

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        maxAge: 30 * 60 * 1000
    }
}));

// ==========================================
// AUTHENTICATION MIDDLEWARE
// ==========================================

function requireLogin(req, res, next) {
    if (!req.session || !req.session.user) {
        return res.status(401).json({
            success: false,
            message: "Please login to continue."
        });
    }

    next();
}

// ==========================================
// USER REGISTRATION
// ==========================================

app.post("/api/register", (req, res) => {
    try {
        const { fullName, email, password } = req.body;

        if (
            typeof fullName !== "string" ||
            !fullName.trim()
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter your full name."
            });
        }

        if (
            typeof email !== "string" ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address. Example: name@gmail.com"
            });
        }

        if (
            typeof password !== "string" ||
            password.length < 8
        ) {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters."
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        const existingUser = db.prepare(
            "SELECT id FROM users WHERE email = ?"
        ).get(cleanEmail);

        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "This email is already registered. Please login."
            });
        }

        const hashedPassword = bcrypt.hashSync(password, 12);

        db.prepare(`
            INSERT INTO users (full_name, email, password)
            VALUES (?, ?, ?)
        `).run(
            fullName.trim(),
            cleanEmail,
            hashedPassword
        );

        res.status(201).json({
            success: true,
            message: "Registration successful! Please login."
        });

    } catch (error) {
        console.error("Registration error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to register. Please try again."
        });
    }
});

// ==========================================
// USER LOGIN
// ==========================================

app.post("/api/login", (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== "string" ||
            typeof password !== "string" ||
            !email.trim() ||
            !password
        ) {
            return res.status(400).json({
                success: false,
                message: "Please enter your email and password."
            });
        }

        const cleanEmail = email.trim().toLowerCase();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid email address."
            });
        }

        const user = db.prepare(
            "SELECT * FROM users WHERE email = ?"
        ).get(cleanEmail);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Account not found. Please register first."
            });
        }

        const passwordMatch = bcrypt.compareSync(
            password,
            user.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Incorrect password. Please try again."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                console.error("Session error:", error);

                return res.status(500).json({
                    success: false,
                    message: "Unable to create login session."
                });
            }

            req.session.user = {
                id: user.id,
                fullName: user.full_name,
                email: user.email
            };

            req.session.save((saveError) => {
                if (saveError) {
                    console.error("Session save error:", saveError);

                    return res.status(500).json({
                        success: false,
                        message: "Unable to save login session."
                    });
                }

                res.json({
                    success: true,
                    message: "Login successful!",
                    user: req.session.user
                });
            });
        });

    } catch (error) {
        console.error("Login error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to login. Please try again."
        });
    }
});

// ==========================================
// CHECK LOGIN STATUS
// ==========================================

app.get("/api/me", (req, res) => {
    if (!req.session || !req.session.user) {
        return res.json({
            success: false,
            loggedIn: false
        });
    }

    res.json({
        success: true,
        loggedIn: true,
        user: req.session.user
    });
});

// ==========================================
// USER LOGOUT
// ==========================================

app.post("/api/logout", (req, res) => {
    if (!req.session) {
        return res.json({
            success: true,
            message: "Logged out successfully."
        });
    }

    req.session.destroy((error) => {
        if (error) {
            console.error("Logout error:", error);

            return res.status(500).json({
                success: false,
                message: "Unable to logout."
            });
        }

        res.clearCookie("connect.sid", {
            httpOnly: true,
            sameSite: "strict",
            secure: process.env.NODE_ENV === "production"
        });

        res.json({
            success: true,
            message: "Logged out successfully!"
        });
    });
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
    res.json({
        success: true,
        message: "BriefBridge backend is running!",
        groqConfigured: Boolean(groq)
    });
});

// ==========================================
// HOME PAGE
// ==========================================

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "home.html"));
});
// ==========================================
// PROTECTED MAIN PAGE
// ==========================================

app.get("/index.html", requireLogin, (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});

// ==========================================
// PROTECT ALL PROJECT API ROUTES
// ==========================================

app.use("/api/projects", requireLogin);
// ==========================================
// GET ALL PREVIOUS PROJECTS
// ==========================================

app.get("/api/projects", (req, res) => {
    try {
        const projects = db.prepare(`
            SELECT id, title, category, description, status, final_brief
            FROM projects
            WHERE user_id = ?
            ORDER BY id DESC
        `).all(req.session.user.id);

        res.json({
            success: true,
            projects
        });

    } catch (error) {
        console.error("Project list retrieval error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to retrieve your projects."
        });
    }
});

// ==========================================
// CHECK GROQ API
// ==========================================

function checkGroq(res) {
    if (!groq) {
        res.status(503).json({
            success: false,
            message: "Groq API key is not configured."
        });

        return false;
    }

    return true;
}

// ==========================================
// ASK AI
// ==========================================

async function askAI(systemPrompt, userPrompt) {
    const completion = await groq.chat.completions.create({
        model: MODEL,
        messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
        ],
        response_format: { type: "json_object" },
        reasoning_effort: "low",
        max_completion_tokens: 3000
    });

    const content = completion.choices[0].message.content;

    if (!content) {
        throw new Error("Groq returned an empty response.");
    }

    return JSON.parse(content);
}

// ==========================================
// GET PROJECT BELONGING TO LOGGED-IN USER
// ==========================================

function getProject(id, userId) {
    return db.prepare(
        "SELECT * FROM projects WHERE id = ? AND user_id = ?"
    ).get(id, userId);
}

// ==========================================
// SAVE UNFINISHED PROJECT PROGRESS
// ==========================================

app.put("/api/projects/:id/progress", (req, res) => {
    try {
        const id = Number(req.params.id);
        const { answers, askedQuestions, clarificationComplete } = req.body;

        if (
            !Number.isInteger(id) ||
            id <= 0 ||
            !answers ||
            typeof answers !== "object" ||
            Array.isArray(answers) ||
            !Array.isArray(askedQuestions) ||
            typeof clarificationComplete !== "boolean"
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid project progress."
            });
        }

        const result = db.prepare(`
            UPDATE projects
            SET answers = ?,
                asked_questions = ?,
                questions_asked = ?,
                clarification_complete = ?
            WHERE id = ? AND user_id = ?
        `).run(
            JSON.stringify(answers),
            JSON.stringify(askedQuestions),
            askedQuestions.length,
            clarificationComplete ? 1 : 0,
            id,
            req.session.user.id
        );

        if (result.changes === 0) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        res.json({
            success: true,
            message: "Project progress saved!"
        });

    } catch (error) {
        console.error("Progress saving error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to save project progress."
        });
    }
});


// ==========================================
// SUBMIT PROJECT
// ==========================================

app.post("/api/projects", (req, res) => {
    try {
        const { title, category, description } = req.body;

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

        const result = db.prepare(`
            INSERT INTO projects (user_id, title, category, description)
            VALUES (?, ?, ?, ?)
        `).run(
            req.session.user.id,
            title.trim(),
            category.trim(),
            description.trim()
        );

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
            message: "Unable to submit project."
        });
    }
});

// ==========================================
// GET PROJECT DETAILS
// ==========================================

app.get("/api/projects/:id", (req, res) => {
    try {
        const id = Number(req.params.id);
        const project = getProject(id, req.session.user.id);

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

// ==========================================
// AI PROJECT ANALYSIS
// ==========================================

app.post("/api/projects/:id/analyze", async (req, res) => {
    try {
        if (!checkGroq(res)) return;

        const id = Number(req.params.id);
        const project = getProject(id, req.session.user.id);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        const analysis = await askAI(
            `You are a professional software project requirements analyst.

Analyse the project carefully.

Return ONLY valid JSON with four array fields:
confirmed, missing, ambiguous, conflicts.

confirmed: requirements clearly stated.
missing: important requirements not specified.
ambiguous: vague statements.
conflicts: contradictory requirements.

Do not invent requirements.`,

            JSON.stringify({
                title: project.title,
                category: project.category,
                description: project.description
            })
        );

        const cleanAnalysis = {
            confirmed: Array.isArray(analysis.confirmed) ? analysis.confirmed : [],
            missing: Array.isArray(analysis.missing) ? analysis.missing : [],
            ambiguous: Array.isArray(analysis.ambiguous) ? analysis.ambiguous : [],
            conflicts: Array.isArray(analysis.conflicts) ? analysis.conflicts : []
        };

        db.prepare(
            "UPDATE projects SET analysis = ? WHERE id = ? AND user_id = ?"
        ).run(
            JSON.stringify(cleanAnalysis),
            id,
            req.session.user.id
        );

        res.json({
            success: true,
            message: "AI project analysis completed!",
            analysis: cleanAnalysis
        });

    } catch (error) {
        console.error("AI analysis error:", error);

        res.status(500).json({
            success: false,
            message: "AI analysis failed. Please try again."
        });
    }
});

// ==========================================
// GENERATE ADAPTIVE CLARIFICATION QUESTIONS
// ==========================================

app.post("/api/projects/:id/next-question", async (req, res) => {
    try {
        if (!checkGroq(res)) return;

        const id = Number(req.params.id);
        const project = getProject(id, req.session.user.id);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        const answers = req.body.answers || {};
        const askedQuestions = req.body.askedQuestions || [];
        const MAX_QUESTIONS = 10;

        if (
            typeof answers !== "object" ||
            answers === null ||
            Array.isArray(answers) ||
            !Array.isArray(askedQuestions)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid clarification data."
            });
        }

        if (askedQuestions.length >= MAX_QUESTIONS) {
            return res.json({
                success: true,
                done: true,
                summary: "The maximum of 10 clarification questions has been completed. Your collected answers are ready for the project brief."
            });
        }

        const result = await askAI(
            `You are an intelligent software project requirements analyst.

Your job is to clarify a software project using the fewest possible questions.

STRICT RULES:

1. Ask only ONE question at a time.
2. Ask at least ONE question for every project.
3. Ask a maximum of 10 questions.
4. Simple projects usually need 1-3 questions.
5. Medium projects usually need 4-6 questions.
6. Complex projects usually need 7-10 questions.
7. Study the project title, category and description.
8. Study all previous answers.
9. Never repeat an already asked question.
10. Never ask for information already provided.
11. Ask only important and relevant questions.
12. Stop when enough information exists to prepare a useful project brief.
13. If 10 questions have been asked, clarification MUST be completed.
14. Do not ask unnecessary questions for optional information.
15. Mark unspecified details as "Not specified" in the final brief.

Return ONLY valid JSON.

When another question is necessary:
{
  "done": false,
  "question": "One clear question",
  "reason": "Why this information is needed"
}

When clarification is complete:
{
  "done": true,
  "summary": "Summary of confirmed requirements"
}`,

            JSON.stringify({
                project: {
                    title: project.title,
                    category: project.category,
                    description: project.description
                },
                previousAnswers: answers,
                alreadyAskedQuestions: askedQuestions,
                questionsAsked: askedQuestions.length,
                maximumQuestions: MAX_QUESTIONS
            })
        );

        if (result.done === true) {
            return res.json({
                success: true,
                done: true,
                summary: result.summary ||
                    "Requirements are sufficiently clear."
            });
        }

        if (
            typeof result.question !== "string" ||
            !result.question.trim()
        ) {
            throw new Error("AI did not generate a valid question.");
        }

        const newQuestion = result.question.trim().toLowerCase();

        if (askedQuestions.some(
            q => String(q).trim().toLowerCase() === newQuestion
        )) {
            return res.json({
                success: true,
                done: true,
                summary: "No new unique clarification question is required. Your requirements are ready."
            });
        }

        res.json({
            success: true,
            done: false,
            question: result.question.trim(),
            reason: result.reason || "",
            questionNumber: askedQuestions.length + 1,
            maximumQuestions: MAX_QUESTIONS
        });

    } catch (error) {
        console.error("Clarification error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to generate the next question."
        });
    }
});

// ==========================================
// GENERATE FINAL AI PROJECT BRIEF
// ==========================================

app.post("/api/projects/:id/generate-brief", async (req, res) => {
    try {
        if (!checkGroq(res)) return;

        const id = Number(req.params.id);
        const project = getProject(id, req.session.user.id);
        const answers = req.body.answers;

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found."
            });
        }

        if (
            !answers ||
            typeof answers !== "object" ||
            Array.isArray(answers)
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid clarification answers are required."
            });
        }

        const briefResult = await askAI(
            `You are a professional software business analyst.

Create a complete and clear project requirements brief.
Use ONLY information supplied by the user.
Do not invent features, technologies, budgets or deadlines.
If information is missing, write "Not specified".

Include these headings:

1. Project Title
2. Project Overview
3. Project Objectives
4. Intended Users
5. Functional Requirements
6. Non-Functional Requirements
7. Platform and Access Requirements
8. Important Constraints
9. Remaining Unresolved Details

Return JSON with one string field named "finalBrief".`,

            JSON.stringify({
                title: project.title,
                category: project.category,
                description: project.description,
                clarificationAnswers: answers
            })
        );

        if (
            typeof briefResult.finalBrief !== "string" ||
            !briefResult.finalBrief.trim()
        ) {
            throw new Error("AI did not generate a valid project brief.");
        }

        const finalBrief = briefResult.finalBrief.trim();

        db.prepare(`
            UPDATE projects
            SET answers = ?, final_brief = ?, status = 'completed'
            WHERE id = ? AND user_id = ?
        `).run(
            JSON.stringify(answers),
            finalBrief,
            id,
            req.session.user.id
        );

        res.json({
            success: true,
            message: "AI project brief generated and saved successfully!",
            finalBrief
        });

    } catch (error) {
        console.error("Brief generation error:", error);

        res.status(500).json({
            success: false,
            message: "Unable to generate the final project brief."
        });
    }
});

// ==========================================
// SAVE ANSWERS AND FINAL BRIEF
// ==========================================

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
            WHERE id = ? AND user_id = ?
        `).run(
            JSON.stringify(answers),
            finalBrief.trim(),
            id,
            req.session.user.id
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

// ==========================================
// STATIC FILES - PROTECTED DASHBOARD
// ==========================================

app.use(express.static(path.join(__dirname, "public"), {
    index: false
}));

// ==========================================
// START SERVER
// ==========================================

app.listen(PORT, () => {
    console.log("-----------------------------------");
    console.log("BriefBridge backend is running!");
    console.log(`Local URL: http://localhost:${PORT}`);
    console.log(`Groq AI configured: ${Boolean(groq)}`);
    console.log("-----------------------------------");
});
