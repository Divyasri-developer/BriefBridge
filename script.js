
// ==========================================
// BRIEFBRIDGE FRONTEND
// ==========================================

let currentProject = null;
let currentQuestions = [];
let currentAnalysis = null;
let currentAnswers = {};
let askedQuestions = [];
let clarificationComplete = false;

const projectForm = document.getElementById("projectForm");
const statusMessage = document.getElementById("statusMessage");
const analysisSection = document.getElementById("analysisSection");
const questionsSection = document.getElementById("questionsSection");
const briefSection = document.getElementById("briefSection");

const MAX_QUESTIONS = 10;

// ==========================================
// HELPER FUNCTIONS
// ==========================================

function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

async function readJSON(response) {
    const responseText = await response.text();

    try {
        return JSON.parse(responseText);
    } catch {
        throw new Error(
            `Server returned an invalid response (HTTP ${response.status}).`
        );
    }
}

// ==========================================
// PROFESSIONAL FINAL BRIEF FORMATTING
// ==========================================

function displayFinalBrief(title, content) {
    const formattedContent = escapeHTML(content)
        .replace(/\r\n/g, "\n")
        .replace(/\n{2,}/g, "</p><p>")
        .replace(/\n/g, "<br>");

    document.getElementById("finalBrief").innerHTML = `
        <div class="professional-brief">
            <div class="brief-header">
                <h2>${escapeHTML(title)}</h2>
                <p>BRIEFBRIDGE | PROJECT REQUIREMENTS DOCUMENT</p>
            </div>

            <div class="brief-content">
                <p>${formattedContent}</p>
            </div>
        </div>
    `;
}

// ==========================================
// CHECK LOGIN AND DISPLAY USER NAME
// ==========================================

async function checkLogin() {
    try {
        const response = await fetch("/api/me");
        const data = await readJSON(response);

        if (!data.loggedIn || !data.user) {
            window.location.href = "login.html";
            return false;
        }

        document.getElementById("userName").textContent =
            "Welcome, " + data.user.fullName + "!";

        return true;

    } catch (error) {
        console.error("Login check error:", error);
        window.location.href = "login.html";
        return false;
    }
}

// ==========================================
// LOGOUT
// ==========================================

document.getElementById("logoutButton").addEventListener("click", async function() {
    if (!confirm("Are you sure you want to logout?")) {
        return;
    }

    try {
        const response = await fetch("/api/logout", {
            method: "POST"
        });

        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Logout failed.");
        }

        window.location.href = "login.html";

    } catch (error) {
        alert(error.message);
    }
});

// ==========================================
// LOAD PREVIOUS PROJECTS
// ==========================================

async function loadPreviousProjects() {
    const projectsList = document.getElementById("projectsList");

    projectsList.innerHTML =
        '<p class="empty-projects">Loading your projects...</p>';

    try {
        const response = await fetch("/api/projects");
        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Unable to load projects.");
        }

        if (!Array.isArray(data.projects) || data.projects.length === 0) {
            projectsList.innerHTML = `
                <div class="empty-projects">
                    <h3>No projects yet</h3>
                    <p>Your created projects will appear here.</p>
                </div>
            `;
            return;
        }

        projectsList.innerHTML = data.projects.map(project => `
            <div class="project-item">
                <div class="project-item-info">
                    <h3>${escapeHTML(project.title)}</h3>
                    <p>${escapeHTML(project.category)}</p>
                    <span class="project-status">
                        ${escapeHTML(project.status || "In Progress")}
                    </span>
                </div>

                <button
                    class="secondary-button view-project-button"
                    data-project-id="${escapeHTML(project.id)}"
                    type="button"
                >
                    View Project
                </button>
            </div>
        `).join("");

        projectsList.querySelectorAll(".view-project-button").forEach(button => {
            button.addEventListener("click", () => {
                viewPreviousProject(button.dataset.projectId);
            });
        });

    } catch (error) {
        console.error("Previous projects error:", error);

        projectsList.innerHTML = `
            <p class="empty-projects">
                Unable to load projects. Please refresh.
            </p>
        `;
    }
}

// ==========================================
// VIEW PREVIOUS PROJECT
// ==========================================

async function viewPreviousProject(projectId) {
    try {
        const response = await fetch(`/api/projects/${projectId}`);
        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Unable to open project.");
        }

        const project = data.project;

        currentProject = project;

        document.getElementById("title").value = project.title;
        document.getElementById("category").value = project.category;
        document.getElementById("description").value = project.description;

        analysisSection.hidden = true;
        questionsSection.hidden = true;
        briefSection.hidden = true;

        if (project.final_brief) {
            displayFinalBrief(project.title, project.final_brief);

            briefSection.hidden = false;
            briefSection.scrollIntoView({ behavior: "smooth" });

        } else if (project.analysis) {
            try {
                currentAnalysis = JSON.parse(project.analysis);
                displayAnalysis(currentAnalysis);
                analysisSection.hidden = false;
                analysisSection.scrollIntoView({ behavior: "smooth" });
            } catch {
                alert("This project does not have a saved analysis.");
            }

        } else {
            document.getElementById("workspace").scrollIntoView({
                behavior: "smooth"
            });

            alert("This project has not been analysed yet. You can analyse it again by submitting the details.");
        }

    } catch (error) {
        alert(error.message);
    }
}

// REFRESH DASHBOARD

document.getElementById("refreshProjectsButton").addEventListener(
    "click",
    loadPreviousProjects
);

// ==========================================
// DISPLAY AI ANALYSIS
// ==========================================

function displayAnalysis(analysis) {
    const container = document.getElementById("analysisResults");

    const createList = items => {
        if (!Array.isArray(items) || !items.length) {
            return "<li>None identified.</li>";
        }

        return items.map(item =>
            `<li>${escapeHTML(item)}</li>`
        ).join("");
    };

    container.innerHTML = `
        <div class="analysis-card">
            <h3>✓ Confirmed Requirements</h3>
            <ul>${createList(analysis.confirmed)}</ul>
        </div>

        <div class="analysis-card">
            <h3>✦ Missing Requirements</h3>
            <ul>${createList(analysis.missing)}</ul>
        </div>

        <div class="analysis-card">
            <h3>? Ambiguous Requirements</h3>
            <ul>${createList(analysis.ambiguous)}</ul>
        </div>

        <div class="analysis-card">
            <h3>⚠ Potential Conflicts</h3>
            <ul>${createList(analysis.conflicts)}</ul>
        </div>
    `;
}

// ==========================================
// SUBMIT PROJECT AND RUN AI ANALYSIS
// ==========================================

projectForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    const title = document.getElementById("title").value.trim();
    const category = document.getElementById("category").value;
    const description = document.getElementById("description").value.trim();

    if (!title || !category || !description) {
        statusMessage.textContent = "Please complete all project details.";
        return;
    }

    const button = projectForm.querySelector("button[type='submit']");
    button.disabled = true;
    button.textContent = "Analysing with AI...";
    statusMessage.textContent = "Saving project...";

    try {
        const response = await fetch("/api/projects", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ title, category, description })
        });

        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Project submission failed.");
        }

        currentProject = data.project;

        currentAnswers = {};
        askedQuestions = [];
        currentQuestions = [];
        clarificationComplete = false;

        await loadPreviousProjects();

        statusMessage.textContent = "AI is analysing your project...";

        const analysisResponse = await fetch(
            `/api/projects/${currentProject.id}/analyze`,
            { method: "POST" }
        );

        const analysisData = await readJSON(analysisResponse);

        if (!analysisResponse.ok) {
            throw new Error(analysisData.message || "AI analysis failed.");
        }

        currentAnalysis = analysisData.analysis;

        displayAnalysis(currentAnalysis);

        statusMessage.textContent = "AI project analysis completed!";

        analysisSection.hidden = false;
        questionsSection.hidden = true;
        briefSection.hidden = true;

        analysisSection.scrollIntoView({ behavior: "smooth" });

    } catch (error) {
        console.error("Project submission error:", error);
        statusMessage.textContent = error.message;
    } finally {
        button.disabled = false;
        button.textContent = "Analyse My Project →";
    }
});

// ==========================================
// DISPLAY QUESTION WITH PROGRESS
// ==========================================

function displayQuestion(question, reason) {
    const container = document.getElementById("questionsContainer");

    currentQuestions.push({
        question,
        reason
    });

    const questionNumber = currentQuestions.length;
    const progress = (questionNumber / MAX_QUESTIONS) * 100;

    container.innerHTML = `
        <div class="question-progress">
            <div class="progress-heading">
                <span>Question ${questionNumber} of ${MAX_QUESTIONS}</span>
                <span>${Math.round(progress)}% completed</span>
            </div>

            <div class="progress-track">
                <div class="progress-fill" style="width: ${progress}%"></div>
            </div>
        </div>

        <div class="question-card">
            <p class="question-label">QUESTION ${questionNumber}</p>

            <label for="aiAnswer">
                ${escapeHTML(question)}
            </label>

            ${reason ? `<p class="question-reason">${escapeHTML(reason)}</p>` : ""}

            <textarea
                id="aiAnswer"
                rows="6"
                placeholder="Type your answer here..."
                required
            >${escapeHTML(currentAnswers[question] || "")}</textarea>
        </div>
    `;
}

// ==========================================
// GET NEXT AI QUESTION
// ==========================================

async function getNextQuestion() {
    const container = document.getElementById("questionsContainer");

    if (askedQuestions.length >= MAX_QUESTIONS) {
        clarificationComplete = true;

        container.innerHTML = `
            <div class="analysis-card">
                <h3>✓ Clarification Completed</h3>
                <p>You have completed all 10 questions.</p>
                <p>Click Generate Project Brief to continue.</p>
            </div>
        `;

        return;
    }

    container.innerHTML = `
        <div class="loading-question">
            <p>✦ AI is preparing your next question...</p>
        </div>
    `;

    const response = await fetch(
        `/api/projects/${currentProject.id}/next-question`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                answers: currentAnswers,
                askedQuestions: askedQuestions
            })
        }
    );

    const data = await readJSON(response);

    if (!response.ok) {
        throw new Error(data.message || "Unable to get AI question.");
    }

    if (data.done === true) {
        clarificationComplete = true;

        container.innerHTML = `
            <div class="analysis-card">
                <h3>✓ Clarification Completed</h3>
                <p>${escapeHTML(data.summary || "Requirements are sufficiently clear.")}</p>
                <p>Click Generate Project Brief to continue.</p>
            </div>
        `;

        return;
    }

    askedQuestions.push(data.question);

    displayQuestion(data.question, data.reason);
}

// ==========================================
// CONTINUE TO CLARIFICATION
// ==========================================

document.getElementById("continueButton").addEventListener(
    "click",
    async function() {
        if (!currentProject) return;

        currentQuestions = [];
        currentAnswers = {};
        askedQuestions = [];
        clarificationComplete = false;

        questionsSection.hidden = false;
        questionsSection.scrollIntoView({ behavior: "smooth" });

        const submitButton = document.querySelector(
            "#questionsForm button[type='submit']"
        );

        submitButton.textContent = "Submit Answer →";

        try {
            await getNextQuestion();
        } catch (error) {
            console.error("Question error:", error);

            document.getElementById("questionsContainer").textContent =
                error.message;
        }
    }
);

// ==========================================
// SUBMIT ANSWER
// ==========================================

document.getElementById("questionsForm").addEventListener(
    "submit",
    async function(event) {
        event.preventDefault();

        if (!currentProject || !currentProject.id) {
            alert("Please submit a project first.");
            return;
        }

        if (clarificationComplete) {
            await generateFinalBrief();
            return;
        }

        const answerField = document.getElementById("aiAnswer");

        if (!answerField || !answerField.value.trim()) {
            alert("Please enter your answer.");
            return;
        }

        const submitButton = event.target.querySelector(
            "button[type='submit']"
        );

        submitButton.disabled = true;
        submitButton.textContent = "AI is processing...";

        try {
            const question =
                currentQuestions[currentQuestions.length - 1].question;

            currentAnswers[question] = answerField.value.trim();

            await getNextQuestion();

            submitButton.textContent = clarificationComplete
                ? "Generate Project Brief →"
                : "Submit Answer →";

        } catch (error) {
            console.error("Clarification error:", error);
            alert(error.message);
        } finally {
            submitButton.disabled = false;
        }
    }
);

// ==========================================
// GENERATE FINAL PROJECT BRIEF
// ==========================================

async function generateFinalBrief() {
    const submitButton = document.querySelector(
        "#questionsForm button[type='submit']"
    );

    submitButton.disabled = true;
    submitButton.textContent = "Generating AI Brief...";

    try {
        const response = await fetch(
            `/api/projects/${currentProject.id}/generate-brief`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    answers: currentAnswers
                })
            }
        );

        const data = await readJSON(response);

        if (!response.ok) {
            throw new Error(data.message || "Brief generation failed.");
        }

        displayFinalBrief(currentProject.title, data.finalBrief);

        questionsSection.hidden = true;
        briefSection.hidden = false;

        await loadPreviousProjects();

        briefSection.scrollIntoView({ behavior: "smooth" });

        alert(data.message || "AI project brief saved successfully!");

    } catch (error) {
        console.error("Final brief error:", error);
        alert(error.message);
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = "Generate Project Brief →";
    }
}

// ==========================================
// DOWNLOAD FINAL BRIEF AS PDF
// ==========================================

document.getElementById("downloadButton").addEventListener(
    "click",
    function() {
        if (!window.jspdf) {
            alert("PDF library not loaded. Please refresh the page.");
            return;
        }

        const { jsPDF } = window.jspdf;
        const doc = new jsPDF();

        const title = currentProject
            ? currentProject.title
            : "Project Brief";

        const content = document.getElementById("finalBrief").innerText;

        doc.setFont("helvetica", "bold");
        doc.setFontSize(20);
        doc.text("BriefBridge", 20, 20);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(15);
        doc.text("Project Requirements Brief", 20, 30);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        const titleLines = doc.splitTextToSize(title, 170);
        doc.text(titleLines, 20, 42);

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);

        const lines = doc.splitTextToSize(content, 170);
        let y = 55 + (titleLines.length - 1) * 6;

        lines.forEach(line => {
            if (y > 275) {
                doc.addPage();
                y = 20;
            }

            doc.text(line, 20, y);
            y += 6;
        });

        doc.save("BriefBridge-Project-Brief.pdf");
    }
);

// ==========================================
// COPY FINAL BRIEF
// ==========================================

document.getElementById("copyButton").addEventListener(
    "click",
    async function() {
        const text = document.getElementById("finalBrief").innerText;

        try {
            await navigator.clipboard.writeText(text);

            this.textContent = "Copied Successfully!";

            setTimeout(() => {
                this.textContent = "Copy Brief";
            }, 2000);

        } catch (error) {
            alert("Unable to copy. Please select and copy the brief manually.");
        }
    }
);

// ==========================================
// INITIAL PAGE LOAD
// ==========================================

async function initializeBriefBridge() {
    const loggedIn = await checkLogin();

    if (loggedIn) {
        await loadPreviousProjects();
    }
}

initializeBriefBridge();

console.log("BriefBridge frontend loaded successfully!");

/* =================================
   BRIEFBRIDGE HORIZONTAL NAVIGATION
================================= */

let activePage = 0;

function setupHorizontalPages() {

    const main = document.querySelector("main");

    if (!main || document.getElementById("pageTrack")) return;

    const originalSections = [
        document.querySelector(".dashboard-main-layout"),
        document.getElementById("dashboardSection"),
        document.getElementById("analysisSection"),
        document.getElementById("questionsSection"),
        document.getElementById("briefSection")
    ];

    const track = document.createElement("div");
    track.id = "pageTrack";

    const viewport = document.createElement("div");
    viewport.id = "pageViewport";

    const pages = [];

    originalSections.forEach((section, index) => {

        if (!section) return;

        const page = document.createElement("div");
        page.className = "horizontal-page";
        page.dataset.page = index;

        page.appendChild(section);

        if (index === 1) {
            const features = document.querySelector(".features");

            if (features) {
                page.appendChild(features);
            }
        }

        const navigation = document.createElement("div");
        navigation.className = "page-navigation";

        navigation.innerHTML = `
            <button type="button" class="previous-page">
                ← Previous
            </button>

            <span class="page-indicator">
                ${index + 1} / 5
            </span>

            <button type="button" class="next-page">
                Next →
            </button>
        `;

        page.appendChild(navigation);

        track.appendChild(page);
        pages.push(page);
    });

    viewport.appendChild(track);

    main.innerHTML = "";
    main.appendChild(viewport);

    function showPage(index) {

        if (index < 0 || index >= pages.length) return;

        activePage = index;

        track.style.transform =
            `translateX(-${index * 100}%)`;

        pages.forEach((page, i) => {

            const previous = page.querySelector(".previous-page");
            const next = page.querySelector(".next-page");

            previous.disabled = i === 0;
            next.disabled = i === pages.length - 1;

            page.querySelector(".page-indicator").textContent =
                `${i + 1} / ${pages.length}`;
        });

        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    pages.forEach((page, index) => {

        page.querySelector(".previous-page")
            .addEventListener("click", () => {
                showPage(index - 1);
            });

        page.querySelector(".next-page")
            .addEventListener("click", () => {
                showPage(index + 1);
            });
    });

    // Existing scrollIntoView calls now navigate horizontally.
    const slideTargets = {
        workspace: 0,
        dashboardSection: 1,
        analysisSection: 2,
        questionsSection: 3,
        briefSection: 4
    };

    Object.entries(slideTargets).forEach(([id, index]) => {

        const element = document.getElementById(id);

        if (element) {
            element.scrollIntoView = function() {
                showPage(index);
            };
        }
    });

    // Dashboard navigation links
    document.querySelectorAll(".dashboard-nav a").forEach(link => {

        link.addEventListener("click", event => {

            const target = link.getAttribute("href");

            const navigationPages = {
                "#workspace": 0,
                "#dashboardSection": 1,
                "#analysisSection": 2,
                "#briefSection": 4
            };

            if (navigationPages[target] !== undefined) {
                event.preventDefault();
                showPage(navigationPages[target]);
            }
        });
    });

    showPage(0);
}

setupHorizontalPages();
// MOBILE TOUCH SWIPE NAVIGATION

let touchStartX = 0;
let touchEndX = 0;

const pageViewport = document.getElementById("pageViewport");

if (pageViewport) {
    pageViewport.addEventListener("touchstart", function(event) {
        touchStartX = event.changedTouches[0].screenX;
    }, { passive: true });

    pageViewport.addEventListener("touchend", function(event) {
        touchEndX = event.changedTouches[0].screenX;

        const difference = touchStartX - touchEndX;

        if (Math.abs(difference) > 70) {
            const buttons = document.querySelectorAll(
                ".horizontal-page"
            );

            if (difference > 0 && activePage < buttons.length - 1) {
                buttons[activePage].querySelector(".next-page").click();
            } else if (difference < 0 && activePage > 0) {
                buttons[activePage].querySelector(".previous-page").click();
            }
        }
    }, { passive: true });
}