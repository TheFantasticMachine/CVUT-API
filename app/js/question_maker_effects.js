export function setupChoices(list, addButton, answers = []) {
    function refresh() {
        addButton.disabled = list.children.length >= 10;
        Array.from(list.children).forEach((row, i) => {
            const letter = String.fromCharCode(65 + i);
            row.querySelector(".answer-letter").textContent = letter;
            row.querySelector(".question_text").setAttribute("aria-label", "Odpověď " + letter);
            row.querySelector("input[type=radio]").value = i;
            row.querySelector("button").hidden = list.children.length <= 4;
        });
    }

    function add(answer = {}) {
        const row = document.createElement("div");
        row.className = "answer-row";
        row.innerHTML = `
            <span class="answer-letter"></span>
            <input class="question_text" type="text" name="answerText" placeholder="Text odpovědi" required>
            <label class="correct-radio-label">
                <input type="radio" name="correctAnswer" required>
                <span class="radio-custom">Správná</span>
            </label>
            <button type="button" class="btn-icon-remove" aria-label="Odebrat možnost">×</button>`;
        list.append(row);
        row.querySelector(".question_text").value = answer.answerText ?? "";
        row.querySelector("input[type=radio]").checked = !!answer.correct;
        row.querySelector("button").onclick = () => {
            if (list.children.length > 4) row.remove();
            refresh();
        };
        refresh();
    }
    answers.forEach(add);
    while (list.children.length < 4) add();
    addButton.onclick = () => {
        if (list.children.length < 10) add();
        list.lastElementChild.querySelector(".question_text").focus();
    };
}
