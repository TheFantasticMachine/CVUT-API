import { setupChoices } from "./question_maker_effects.js";
import { questionApi } from "./question_api.js";

const form = document.getElementById("question-form");
const fields = document.getElementById("maker-fields");
const notice = document.getElementById("maker-message");
const submit = form.querySelector('[type="submit"]');
const list = document.getElementById("answers-list");
const editId = new URLSearchParams(location.search).get("edit");

function showError(error) {
    notice.className = "error";
    notice.textContent = error.message;
}

async function init() {
    let question;
    if (editId !== null) {
        if (!/^\d+$/.test(editId)) throw new Error("Neplatné číslo otázky.");
        question = await questionApi("get?id=" + editId);
        if (!question.canEdit) throw new Error("K úpravě této otázky nemáte oprávnění.");
        document.getElementById("maker-title").textContent = "Upravit otázku #" + editId;
        submit.textContent = "Uložit a odeslat znovu ke schválení";
        form.elements.assignment.value = question.assignment;
        form.elements.categoryID.value = question.categoryID ?? "";
        form.elements.difficulty.value = question.difficulty ?? 5;
        document.getElementById("difficulty-val").textContent = form.elements.difficulty.value;
    }
    setupChoices(list, document.getElementById("add-answer-btn"), question?.answers);
    fields.disabled = false;
    submit.disabled = form.elements.categoryID.options.length < 2;
    notice.textContent = question?.reviewMessage || "";
}

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (submit.disabled) return;
    const payload = {
        categoryID: Number(form.elements.categoryID.value),
        assignment: form.elements.assignment.value.trim(),
        difficulty: Number(form.elements.difficulty.value),
        answers: Array.from(list.children, row => ({
            answerText: row.querySelector('[name="answerText"]').value.trim(),
            correct: row.querySelector('[name="correctAnswer"]').checked
        }))
    };
    fields.disabled = submit.disabled = true;
    notice.className = "";
    notice.textContent = "Ukládání…";
    try {
        const saved = await questionApi(editId || "add", editId ? "PUT" : "POST", payload);
        if (saved.status !== "success" || !saved.questionID) throw new Error("Server nepotvrdil uložení.");
        notice.className = "saved";
        notice.textContent = "Otázka #" + saved.questionID + " je uložená a čeká na schválení. ";
        const link = document.createElement("a");
        link.href = "/questions?id=" + saved.questionID;
        link.textContent = "Zobrazit v bance";
        notice.append(link);
        const next = document.createElement("a");
        next.href = "/question_maker";
        next.textContent = "Vytvořit další otázku";
        submit.replaceWith(next);
    } catch (error) {
        fields.disabled = submit.disabled = false;
        showError(error);
    }
});
init().catch(showError);
