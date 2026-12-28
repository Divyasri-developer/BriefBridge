
// BriefBridge frontend functionality

let currentProject = null;
let currentQuestions = [];
let currentAnalysis = null;

// Get HTML elements
const projectForm = document.getElementById("projectForm");
const statusMessage = document.getElementById("statusMessage");
const analysisSection = document.getElementById("analysisSection");
const questionsSection = document.getElementById("questionsSection");
const briefSection = document.getElementById("briefSection");

// Escape HTML to prevent unsafe user content
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

// Safely read JSON responses
async function readJSON(response) {
    const responseText = await response.text();

    console.log("API response:", response.status, responseText);

    try {
        return JSON.parse(responseText);
    } catch (error) {
        throw new Error(
            `Server returned a non-JSON response (HTTP ${response.status}). Check the backend API route.`
        );
    }
}

// Show analysis cards
function displayAnalysis(analysis) {
    const container = document.getElementById("analysisResults");

    const createList = items => {
        if (!items.length) {
            return "<li>No details identified yet.</li>";
        }

        return items.map(item =>
            `<li>${escapeHTML(item)}</li>`
        ).join("");
    };

    container.innerHTML = `
        <div class="analysis-card">
            <h3>✓ Information provided</h3>
            <ul>${createList(analysis.confirmed)}</ul>
        </div>

        <div class="analysis-card">
            <h3>✦ Details to clarify</h3>
            <ul>${createList(analysis.missing)}</ul>
        </div>

        <div class="analysis-card">
            <h3>? Potentially ambiguous terms</h3>
            <ul>${createList(analysis.ambiguous)}</ul>
        </div>

        <div class="analysis-card">
            <h3>⚠ Items to review</h3>
            <ul>${createList(analysis.conflicts)}</ul>
        </div>

        <p style="grid-column:1/-1;color:#777;font-size:12px;">
            Initial rule-based analysis. AI-powered analysis will be
            connected in the next development stage.
        </p>
    `;
}

// Initial rule-based analysis
function analyzeProject(project) {
    const description = project.description;
    const lowerDescription = description.toLowerCase();

    const confirmed = [
        "Project: " + project.title,
        "Category: " + project.category,
        "Client description has been provided."
    ];

    const missing = [
        "Who are the intended users?",
        "What are the main features required?",
        "Is user login or registration necessary?",
        "Is an administrator dashboard required?",
        "What is the expected platform and timeline?"
    ];

    const vagueTerms = [
        "user-friendly",
        "easy to use",
        "modern",
        "fast",
        "secure",
        "advanced",
        "simple"
    ];

    const foundAmbiguous = vagueTerms.filter(term =>
        lowerDescription.includes(term)
    );

    const ambiguous = foundAmbiguous.length
        ? foundAmbiguous.map(term =>
            `Clarify what "${term}" means in your project.`
        )
        : ["No obvious vague terms detected by the initial checks."];

    const conflicts = [];

    if (
        lowerDescription.includes("online") &&
        lowerDescription.includes("offline")
    ) {
        conflicts.push(
            "Both online and offline operation are mentioned. Clarify the expected internet requirements."
        );
    }

    if (
        lowerDescription.includes("free") &&
        lowerDescription.includes("paid")
    ) {
        conflicts.push(
            "Both free and paid options are mentioned. Clarify the intended pricing model."
        );
    }

    if (conflicts.length === 0) {
        conflicts.push(
            "No obvious conflicting statements detected by the initial checks."
        );
    }

    return {
        confirmed,
        missing,
        ambiguous,
        conflicts
    };
}

// Create clarification questions
function createQuestions() {
    const container = document.getElementById("questionsContainer");

    currentQuestions = [
        {
            name: "users",
            question: "Who will use this application?",
            type: "text",
            placeholder: "Example: College students and administrators"
        },
        {
            name: "features",
            question: "What are the main features you expect?",
            type: "textarea",
            placeholder: "List the important features..."
        },
        {
            name: "login",
            question: "Should users log in to the application?",
            type: "select",
            options: ["Yes", "No", "Not decided"]
        },
        {
            name: "admin",
            question: "Do you need an administrator dashboard?",
            type: "select",
            options: ["Yes", "No", "Not decided"]
        },
        {
            name: "platform",
            question: "Where should the application work?",
            type: "select",
            options: [
                "Website",
                "Mobile application",
                "Both website and mobile",
                "Not decided"
            ]
        },
        {
            name: "timeline",
            question: "What is your expected development timeline?",
            type: "text",
            placeholder: "Example: 2 months"
        }
    ];

    container.innerHTML = currentQuestions.map((item, index) => {
        let field;

        if (item.type === "textarea") {
            field = `
                <textarea
                    name="${item.name}"
                    rows="3"
                    placeholder="${escapeHTML(item.placeholder)}"
                ></textarea>`;
        } else if (item.type === "select") {
            field = `
                <select name="${item.name}">
                    <option value="">Choose an answer</option>
                    ${item.options.map(option =>
                        `<option value="${escapeHTML(option)}">${escapeHTML(option)}</option>`
                    ).join("")}
                </select>`;
        } else {
            field = `
                <input
                    type="text"
                    name="${item.name}"
                    placeholder="${escapeHTML(item.placeholder)}"
                >`;
        }

        return `
            <div class="question-card">
                <label for="${item.name}">
                    ${index + 1}. ${escapeHTML(item.question)}
                </label>
                ${field.replace(
                    `name="${item.name}"`,
                    `name="${item.name}" id="${item.name}"`
                )}
            </div>
        `;
    }).join("");
}

// Submit project details
projectForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const title = document.getElementById("title").value.trim();
    const category = document.getElementById("category").value;
    const description = document.getElementById("description").value.trim();

    if (!title || !category || !description) {
        statusMessage.textContent = "Please complete all project details.";
        return;
    }

    const submitButton = projectForm.querySelector("button[type='submit']");
    submitButton.disabled = true;
    submitButton.textContent = "Submitting...";
    statusMessage.textContent = "Saving your project...";

    try {
        const response = await fetch("/api/projects", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                title,
                category,
                description
            })
        });

        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Project submission failed.");
        }

        currentProject = data.project;
        currentAnalysis = analyzeProject(currentProject);

        displayAnalysis(currentAnalysis);

        statusMessage.textContent = "Project submitted successfully!";

        analysisSection.hidden = false;
        questionsSection.hidden = true;
        briefSection.hidden = true;

        analysisSection.scrollIntoView({ behavior: "smooth" });

    } catch (error) {
        console.error("Project submission error:", error);
        statusMessage.textContent = error.message;
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Analyse My Project →";
    }
});

// Continue to clarification
document.getElementById("continueButton").addEventListener("click", function() {
    if (!currentProject) return;

    createQuestions();

    questionsSection.hidden = false;
    questionsSection.scrollIntoView({ behavior: "smooth" });
});

// Submit clarification answers and save final brief
document.getElementById("questionsForm").addEventListener("submit", async function(event) {
    event.preventDefault();

    if (!currentProject || !currentProject.id) {
        alert("Please submit a project first.");
        return;
    }

    const submitButton = event.target.querySelector("button[type='submit']");

    submitButton.disabled = true;
    submitButton.textContent = "Saving your answers...";

    try {
        const formData = new FormData(event.target);
        const answers = Object.fromEntries(formData.entries());

        const finalBrief = document.getElementById("finalBrief");

        const answerList = currentQuestions.map(item => {
            const answer = answers[item.name] || "Not provided";

            return `
                <li>
                    <strong>${escapeHTML(item.question)}</strong><br>
                    ${escapeHTML(answer)}
                </li>
            `;
        }).join("");

        finalBrief.innerHTML = `
            <h2>${escapeHTML(currentProject.title)}</h2>

            <h3>Project overview</h3>
            <p>${escapeHTML(currentProject.description)}</p>

            <h3>Project category</h3>
            <p>${escapeHTML(currentProject.category)}</p>

            <h3>Confirmed information</h3>
            <ul>
                ${currentAnalysis.confirmed.map(item =>
                    `<li>${escapeHTML(item)}</li>`
                ).join("")}
            </ul>

            <h3>Clarification answers</h3>
            <ol>${answerList}</ol>

            <h3>Ambiguous requirements</h3>
            <ul>
                ${currentAnalysis.ambiguous.map(item =>
                    `<li>${escapeHTML(item)}</li>`
                ).join("")}
            </ul>

            <h3>Potential conflicts</h3>
            <ul>
                ${currentAnalysis.conflicts.map(item =>
                    `<li>${escapeHTML(item)}</li>`
                ).join("")}
            </ul>

            <p><strong>Project status:</strong> Clarification completed</p>
        `;

        // Send answers and final brief to backend
        const response = await fetch(
            `/api/projects/${currentProject.id}/complete`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    answers: answers,
                    finalBrief: finalBrief.innerText
                })
            }
        );

        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Unable to save project.");
        }

        questionsSection.hidden = true;
        briefSection.hidden = false;

        briefSection.scrollIntoView({ behavior: "smooth" });

        alert(data.message || "Your project brief has been saved successfully!");

    } catch (error) {
        console.error("Final brief error:", error);
        alert(error.message);

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Generate Project Brief →";
    }
});

// Download final project brief
document.getElementById("downloadButton").addEventListener("click", function() {
    const text = document.getElementById("finalBrief").innerText;

    const blob = new Blob([text], {
        type: "text/plain;charset=utf-8"
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "BriefBridge-Project-Brief.txt";

    link.click();

    URL.revokeObjectURL(url);
});

console.log("BriefBridge frontend loaded successfully!");
