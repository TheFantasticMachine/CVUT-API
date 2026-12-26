import { questionApi } from "./question_api.js";

const dialog = document.getElementById("question-popup-wrapper");
const add = document.getElementById("btn-add");
const list = document.getElementById("add-question-popup-content");
const search = document.getElementById("pool-search-input");
const category = document.getElementById("pool-category-filter");
const refresh = document.getElementById("pool-refresh");
let subjectId, questions = null, loadNumber = 0;
const bankLink = dialog.querySelector(".pool-subject a");
const categoryWarning = document.createElement("p");
categoryWarning.setAttribute("role", "status");
categoryWarning.hidden = true;
list.before(categoryWarning);

document.addEventListener("testSaveLoaded", event => {
    subjectId = event.detail.subjectId;
    dialog.querySelector(".subject").textContent = document.getElementById("display-subject-tag").textContent;
    bankLink.href = "/questions?subject=" + subjectId;
    add.disabled = false;
}, {once:true});

add.onclick = () => {
    search.value = "";
    category.value = "";
    dialog.showModal();
    load();
};
dialog.querySelector(".close").onclick = () => dialog.close();
dialog.onclick = e => { if (e.target === dialog) dialog.close(); };
search.oninput = category.onchange = render;
refresh.onclick = load;

async function subjectCategories() {
    // A category belongs to its subject even when every question is awaiting review.
    const response = await fetch("/api/category/by-subject-id?id=" + encodeURIComponent(subjectId),
        {cache: "no-store"});
    if (!response.ok) throw new Error("Kategorie se nepodařilo načíst.");
    const result = await response.json();
    return result.filter(c => String(c.subjectID) === String(subjectId));
}

async function load() {
    const current = ++loadNumber;
    const previous = category.value;
    questions = null;
    category.disabled = refresh.disabled = true;
    categoryWarning.hidden = true;
    list.textContent = "Načítání kategorií a otázek…";
    const [groups, pool] = await Promise.allSettled([
        subjectCategories(), questionApi("by-subject-id?subjectId=" + encodeURIComponent(subjectId))
    ]);
    if (current !== loadNumber) return;

    refresh.disabled = false;
    const names = new Map();
    if (groups.status === "fulfilled") {
        for (const c of groups.value) names.set(String(c.categoryID), c.categoryName);
    } else {
        categoryWarning.textContent = "Úplný seznam kategorií se nepodařilo načíst. Zkuste Obnovit.";
        categoryWarning.hidden = false;
    }
    if (pool.status === "fulfilled") {
        questions = pool.value;
        // Keep usable questions filterable if the separate category request failed.
        for (const q of questions) {
            const id = String(q.categoryID);
            if (!names.has(id)) names.set(id, q.categoryName);
        }
    }

    category.replaceChildren(new Option("Všechny kategorie", ""));
    const groupsByName = [...names].map(([id, name]) => [id, name || "Kategorie " + id])
        .sort((a, b) => a[1].localeCompare(b[1], "cs", {numeric: true}));
    for (const [id, name] of groupsByName) {
        const option = new Option(name, id);
        option.dataset.name = name;
        category.add(option);
    }
    category.value = names.has(previous) ? previous : "";
    category.disabled = !names.size;
    if (pool.status === "rejected") {
        list.textContent = pool.reason.message;
        return;
    }
    render();
}

function render() {
    if (!questions) return;
    const selected = category.value;
    const params = new URLSearchParams({subject: subjectId});
    if (selected) params.set("category", selected);
    bankLink.href = "/questions?" + params;

    const used = window.TestManager.getActiveVariantQuestionIDs();
    const counts = new Map();
    for (const q of questions) {
        if (used.has(q.questionID)) continue;
        const id = String(q.categoryID);
        counts.set(id, (counts.get(id) || 0) + 1);
    }
    for (const option of category.options) {
        if (option.value) option.textContent = option.dataset.name + " (" + (counts.get(option.value) || 0) + ")";
    }

    const scoped = questions.filter(q => !selected || String(q.categoryID) === selected);
    const available = scoped.filter(q => !used.has(q.questionID));
    const query = search.value.toLowerCase().trim();
    const visible = available.filter(q => q.assignment.toLowerCase().includes(query) || "#" + q.questionID === query);
    list.replaceChildren();
    if (!scoped.length) {
        if (category.options.length === 1 && categoryWarning.hidden) {
            list.textContent = "Tento předmět zatím nemá žádné kategorie.";
        } else {
            list.textContent = (selected ? "V této kategorii" : "Pro tento předmět") +
                " zatím nejsou připravené otázky. V bance zkontrolujte schválení a správné odpovědi.";
        }
    } else if (!available.length) {
        list.textContent = selected ? "Všechny otázky z této kategorie už v této variantě jsou."
            : "Všechny dostupné otázky už v této variantě jsou.";
    } else if (!visible.length) {
        list.textContent = "Zadaným filtrům neodpovídá žádná dostupná otázka.";
    } else {
        const usage = window.TestManager.getQuestionVariantUsageMap();
        visible.forEach(q => list.append(cardFor(q, usage[q.questionID] || [])));
    }
}

function cardFor(q, usedVariants) {
    const card = document.getElementById("pool-card").content.firstElementChild.cloneNode(true);
    card.dataset.questionId = q.questionID;
    card.querySelector(".question-assignment").textContent = q.assignment;
    card.querySelector(".category-tag").textContent = q.categoryName;
    card.querySelector(".difficulty-tag").textContent = "Obtížnost " + q.difficulty + "/10";
    const dots = card.querySelector(".variant-indicators");
    for (const letter of window.TestManager.getAllVariantLetters()) {
        const dot = document.createElement("span");
        dot.className = "v-dot" + (usedVariants.includes(letter) ? " active" : "");
        dot.textContent = letter;
        dots.append(dot);
    }
    const picker = card.querySelector(".preview-answers-drawer");
    const toggle = card.querySelector(".btn-toggle-answers");
    toggle.onclick = () => {
        toggle.setAttribute("aria-expanded", String(picker.classList.toggle("open")));
    };

    const plus = card.querySelector(".btn-add-circle");
    const right = q.answers.find(a => a.correct);
    const wrong = q.answers.filter(a => !a.correct);
    const selected = new Set(wrong.slice(0, 3));
    const count = document.createElement("span");
    picker.append(count);
    function update() {
        count.textContent = "Vyberte tři nesprávné možnosti (" + selected.size + "/3).";
        plus.disabled = selected.size !== 3;
    }
    [right, ...wrong].forEach((answer, i) => {
        const row = document.createElement("label");
        row.className = "answer-row";
        if (answer.correct) {
            row.classList.add("correct");
            row.append("✓ ");
        } else {
            const box = document.createElement("input");
            box.type = "checkbox";
            box.checked = selected.has(answer);
            box.onchange = () => {
                if (box.checked) selected.add(answer);
                else selected.delete(answer);
                update();
            };
            row.append(box);
        }
        row.append(String.fromCharCode(65 + i) + ") " + answer.answerText);
        picker.append(row);
    });
    update();

    plus.onclick = () => {
        if (selected.size !== 3) return;
        const answers = [right, ...selected].map(a => ({...a}));
        for (let i = answers.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [answers[i], answers[j]] = [answers[j], answers[i]];
        }
        const {questionID, categoryID, assignment, difficulty, status} = q;
        const instanceId = crypto.randomUUID?.() ?? (questionID + "-" + Date.now());
        window.TestManager.addQuestionToActiveVariant({questionID, categoryID, assignment, difficulty, status, instanceId, answers});
        render();
    };
    return card;
}
