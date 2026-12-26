document.addEventListener("DOMContentLoaded", async () => {
    const dialog = document.getElementById("new-test-dialog");
    const openButtons = document.querySelectorAll(".open-new-test-btn");
    const closeBtn = document.getElementById("btn-close-dialog");
    const cancelBtn = document.getElementById("btn-cancel-dialog");
    const form = document.getElementById("form-new-test");

    openButtons.forEach(btn => {
        btn.addEventListener("click", () => dialog.showModal());
    });

    const closeDialog = () => dialog.close();
    if (closeBtn) closeBtn.addEventListener("click", closeDialog);
    if (cancelBtn) cancelBtn.addEventListener("click", closeDialog);

    // Handle submission: store chosen title & subject, then navigate to test maker
    if (form) {
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const titleInput = document.getElementById("new-test-title").value.trim();
            const subjectSelect = document.getElementById("new-test-subject");
            const subjectName = subjectSelect.options[subjectSelect.selectedIndex].text;
            const subjectId = subjectSelect.value;

            try {
                const payload = {
                    title: titleInput,
                    subject_name: subjectName,
                    subject_id: subjectId
                };

                const response = await fetch("/api/test_save/new", {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(payload)
                });

                if (!response.ok) {
                    throw new Error("test was not created");
                }

                const request = await response.json();
                sessionStorage.setItem("current_test_id", request.testId);
                window.location.href = `/test_maker`;
            }
            catch (error) {
                alert("Test se nepodařilo vytvořit. Zkontrolujte přihlášení a vybraný předmět.");
            }
        });
    }

    let loadedTestSummaries = null;
    try {
        const userResponse = await fetch("/api/user/current");
        if (!userResponse.ok) {
            throw new Error("user not loaded")
        }
        const user = await userResponse.json();

        document.querySelector(".user-name").innerText = user.username;
        document.querySelector(".user-role").innerText = user.role.toLowerCase();


        const testSummariesResponse = await fetch(`/api/test_save/summaries-by-user-id?userId=${user.Id ?? user.id}`);
        if (!testSummariesResponse.ok) {
            throw new Error("summaries not found");
        }
        loadedTestSummaries = await testSummariesResponse.json();
        crateTestCardElements();
    }
    catch (error) {
        console.error(error.message);
    }

    function getVariantLetters(summary) {
        let result = "(";
        summary.variants.forEach(letter => {
            result += letter;
            if (summary.variants[summary.variants.length - 1] !== letter) {
                result += ", ";
            }
        });
        result += ")";
        return result;
    }

    function testRedirect(summary) {
        sessionStorage.setItem("current_test_id", summary.testId);
        window.location.href = '/test_maker';
    }

    function crateTestCardElements() {
        const testGrid = document.querySelector(".tests-grid");
        loadedTestSummaries.forEach(summary => {
            const testCard = document.createElement("article");
            testCard.classList.add("test-item-card");
            testCard.innerHTML = `
            <div class="test-card-top">
                    <span class="subject-badge math"></span>
                    <span class="test-status"></span>
                </div>
                <h3 class="test-title"></h3>
                <div class="test-meta-info">
                    <span><i class="fa-solid fa-layer-group"></i></span>
                </div>
                <div class="test-card-actions">
                    <a href="/test_maker" class="btn-edit-test">
                      ${summary.status !== 'DRAFT' ? 'Open Test' : 'Continue Editing' }  
                    </a>
                </div>
            `;
            testCard.querySelector(".test-title").textContent = summary.title;
            testCard.querySelector(".subject-badge").textContent = summary.subjectName;
            const status = testCard.querySelector(".test-status");
            status.textContent = summary.status;
            status.classList.add(summary.status.toLowerCase());
            testCard.querySelector(".test-meta-info span").append(
                " " + summary.variants.length + " " + getVariantLetters(summary));
            testGrid.appendChild(testCard);

            testCard.querySelector('a.btn-edit-test').addEventListener("click", (e) => {
                e.preventDefault();
                testRedirect(summary)
            });
        });
    }
});