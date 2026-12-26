import { questionApi } from "./question_api.js";

const el = id => document.getElementById(id);
const search = el("search"), subject = el("subject"), category = el("category"), mine = el("mine");
const tabs = document.querySelectorAll("[data-filter]");
const dialog = el("confirm");
const params = new URLSearchParams(location.search);
const pageSize = 20;
let questions = [], page = 1, loaded = false;
let filter = location.pathname === "/admin/approval" ? "pending" : "all";
if (params.has("id")) search.value = "#" + params.get("id");

const matches = {
    all: () => true,
    pending: q => q.status === "PENDING" && !q.problem,
    ready: q => q.ready,
    fix: q => !!q.problem || (q.status !== "PENDING" && !q.ready)
};
const normalize = text => String(text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const inSubject = q => !subject.value || String(q.subjectID) === subject.value;

function options(select, choices, previous) {
    select.length = 1;
    const entries = Array.from(choices).sort((a, b) => a[1].localeCompare(b[1], "cs"));
    for (const [id, label] of entries) select.add(new Option(label, id));
    select.value = choices.has(previous) ? previous : "";
}

function updateCategories() {
    const choices = new Map();
    questions.filter(inSubject).forEach(q => {
        if (q.categoryName) choices.set(String(q.categoryID), q.categoryName + (subject.value ? "" : " · " + q.subjectName));
    });
    const selected = category.value || params.get("category");
    // A test may link to a category with no saved questions yet.
    if (selected && /^\d+$/.test(selected) && !choices.has(selected)) {
        choices.set(selected, "Kategorie #" + selected);
    }
    options(category, choices, selected);
    params.delete("category");
}

async function load(message = "") {
    el("refresh").disabled = true;
    el("notice").textContent = "";
    el("questions").textContent = "Načítání otázek…";
    el("pages").hidden = true;
    el("count").textContent = "";
    loaded = false;
    try {
        questions = await questionApi("all");
        const choices = new Map();
        questions.forEach(q => {
            if (q.subjectName) choices.set(String(q.subjectID), q.subjectName);
        });
        const selected = subject.value || params.get("subject");
        if (selected && /^\d+$/.test(selected) && !choices.has(selected)) {
            choices.set(selected, "Předmět #" + selected);
        }
        options(subject, choices, selected);
        params.delete("subject");
        updateCategories();
        loaded = true;
        render();
        el("notice").textContent = message;
    } catch (error) {
        el("questions").textContent = message + " " + error.message;
        tabs.forEach(tab => tab.querySelector("span").textContent = "–");
    } finally {
        el("refresh").disabled = false;
    }
}

function render() {
    if (!loaded) return;
    const text = normalize(search.value.trim());
    const rows = questions.filter(q => {
        if (!inSubject(q) || (mine.checked && !q.mine)) return false;
        if (category.value && String(q.categoryID) !== category.value) return false;
        if (/^#\d+$/.test(text)) return "#" + q.questionID === text;
        return !text || normalize(q.assignment).includes(text)
            || q.answers.some(a => normalize(a.answerText).includes(text));
    });
    tabs.forEach(tab => {
        const key = tab.dataset.filter;
        tab.setAttribute("aria-pressed", String(key === filter));
        tab.querySelector("span").textContent = rows.filter(matches[key]).length;
    });
    const filtered = rows.filter(matches[filter]);
    const pages = Math.ceil(filtered.length / pageSize);
    page = Math.max(1, Math.min(page, pages));
    const start = (page - 1) * pageSize;
    const visible = filtered.slice(start, start + pageSize);
    el("count").textContent = filtered.length ? `Zobrazeno ${start + 1}–${start + visible.length} z ${filtered.length}` : "Žádné otázky";
    el("clear").hidden = !(text || subject.value || category.value || mine.checked || filter !== "all");
    el("pages").hidden = pages <= 1;
    el("page").textContent = page + " / " + pages;
    el("prev").disabled = page <= 1;
    el("next").disabled = page >= pages;
    el("questions").replaceChildren(...visible.map(makeRow));
    if (!visible.length) {
        el("questions").textContent = questions.length ? "Těmto filtrům neodpovídá žádná otázka." : "V bance zatím nejsou žádné otázky.";
    }
}

function makeRow(q) {
    const row = el("row").content.firstElementChild.cloneNode(true);
    const part = selector => row.querySelector(selector);
    row.dataset.id = q.questionID;
    part("details").open = search.value.trim() === "#" + q.questionID;
    part(".number").textContent = "#" + q.questionID;
    part("strong").textContent = q.assignment || "(bez zadání)";
    part("small").textContent = [q.subjectName || "Bez předmětu", q.categoryName || "Bez kategorie",
        "Obtížnost " + (q.difficulty ?? "–") + "/10"].join("  ·  ");
    const pending = q.status === "PENDING";
    const state = q.ready ? "ready" : matches.fix(q) ? "fix" : "pending";
    part(".state").classList.add(state);
    part(".state").textContent = {ready: "Pro test", pending: "Ke schválení", fix: "K opravě"}[state];
    const status = {APPROVED:"Schváleno", PENDING:"Čeká na schválení", REJECTED:"Vráceno k úpravě", DRAFT:"Návrh"};
    part(".info").textContent = [
        q.mine ? "Moje otázka" : "Autor #" + (q.userID ?? "–"),
        status[q.status] || q.status || "Bez stavu",
        q.parentID ? "Revize #" + q.parentID : null
    ].filter(Boolean).join("  ·  ");
    const manager = q.adminID ? "správce předmětu #" + q.adminID + " nebo administrátor" : "administrátor";
    part(".reason").textContent = q.ready ? "K dispozici při tvorbě testu pro předmět " + q.subjectName + "."
        : pending && !q.problem ? "Otázku může schválit " + manager + "."
        : "Než bude otázka dostupná v testu, je potřeba ji upravit a znovu schválit.";
    if (q.problem) {
        part(".warning").hidden = false;
        part(".warning").textContent = q.problem;
    }
    if (q.reviewMessage) {
        part(".note").hidden = false;
        part(".note").textContent = "Poznámka k úpravě · " + q.reviewMessage;
    }
    showAnswers(part("ol"), q);
    part(".edit").hidden = !q.canEdit;
    part(".edit").href = "/question_maker?edit=" + q.questionID;
    part(".delete").hidden = !q.canDelete;
    part(".approve").hidden = !(q.canReview && pending && !q.problem);
    part(".feedback").hidden = !(q.canReview && pending);
    // Keep reviewer actions beside the disclosure control, outside the collapsed details.
    if (q.canReview) {
        const tools = part(".review-actions");
        tools.hidden = false;
        tools.setAttribute("aria-label", "Správa otázky #" + q.questionID);
        tools.append(part(".approve"), part(".delete"));
    }
    for (const key of ["delete", "approve", "feedback"]) {
        part("." + key).onclick = () => ask(q, key);
    }
    return row;
}

function showAnswers(container, q) {
    q.answers.forEach(answer => {
        const li = document.createElement("li");
        li.textContent = answer.answerText;
        if (answer.correct) {
            li.className = "correct";
            li.append("  ✓ Správná odpověď");
        }
        container.append(li);
    });
}

const actions = {
    delete: ["Smazat", "Otázku a její odpovědi trvale odstraníte z banky. V uložených testech zůstanou jejich kopie.", "smazána"],
    approve: ["Schválit", "Otázka se zpřístupní v testech pro tento předmět.", "schválena"],
    feedback: ["Vrátit k úpravě", "Autor uvidí poznámku v bance otázek.", "vrácena k úpravě"]
};
const feedback = dialog.querySelector("textarea");
const apply = el("apply");
const cancel = el("cancel");
cancel.onclick = () => dialog.close();
dialog.oncancel = event => { if (apply.disabled) event.preventDefault(); };
function ask(q, action) {
    const [label, impact, result] = actions[action];
    el("dialog-title").textContent = label + " · #" + q.questionID;
    el("preview").textContent = q.assignment;
    const answers = el("review-answers");
    answers.replaceChildren();
    answers.hidden = action !== "approve";
    if (!answers.hidden) showAnswers(answers, q);
    el("impact").textContent = impact;
    el("feedback-label").hidden = feedback.disabled = action !== "feedback";
    feedback.value = "";
    el("action-error").textContent = "";
    apply.textContent = label;
    apply.className = action === "delete" ? "danger" : "primary";
    dialog.querySelector("form").onsubmit = async event => {
        event.preventDefault();
        if (apply.disabled) return;
        apply.disabled = cancel.disabled = true;
        try {
            if (action === "delete") await questionApi(q.questionID, "DELETE");
            else await questionApi(q.questionID + "/" + action, "POST",
                action === "feedback" ? {message: feedback.value.trim()} : undefined);
            dialog.close();
            if (action === "delete" && search.value === "#" + q.questionID) search.value = "";
            await load(`Otázka #${q.questionID} byla ${result}.`);
        } catch (error) {
            el("action-error").textContent = error.message;
        } finally {
            apply.disabled = cancel.disabled = false;
        }
    };
    dialog.showModal();
}

function resetPage() {
    page = 1;
    el("notice").textContent = "";
    render();
}
tabs.forEach(tab => tab.onclick = () => { filter = tab.dataset.filter; resetPage(); });
search.oninput = mine.onchange = category.onchange = resetPage;
subject.onchange = () => { category.value = ""; updateCategories(); resetPage(); };
el("refresh").onclick = () => load();
el("clear").onclick = () => {
    search.value = subject.value = category.value = "";
    mine.checked = false;
    filter = "all";
    updateCategories();
    resetPage();
};
function turnPage(delta) {
    page += delta;
    render();
    el("count").scrollIntoView({block: "start"});
}
el("next").onclick = () => turnPage(1);
el("prev").onclick = () => turnPage(-1);
load();
