const interestGrid = document.getElementById("interestGrid");
const continueBtn = document.getElementById("continueBtn");
const skipBtn = document.getElementById("skipBtn");
const interestCount = document.getElementById("interestCount");
const interestMessage = document.getElementById("interestMessage");

const interestInputs = interestGrid.querySelectorAll("input[type='checkbox']");

function getSelectedInterests() {
    return [...interestInputs]
        .filter(input => input.checked)
        .map(input => input.value);
}

function updateInterestUI() {
    let selectedCount = 0;

    interestInputs.forEach(input => {
        const card = input.closest(".interest-card");
        card.classList.toggle("selected", input.checked);

        if (input.checked) selectedCount++;
    });

    interestCount.textContent =
        `${selectedCount} ${selectedCount === 1 ? "topic" : "topics"} selected`;
}

interestInputs.forEach(input => {
    input.addEventListener("change", updateInterestUI);
});

async function loadExistingInterests() {
    if (!localStorage.getItem("newsphere_token")) {
        window.location.href = "login.html";
        return;
    }

    try {
        const result = await getPreferences();

        interestInputs.forEach(input => {
            input.checked = (result.categories || []).includes(input.value);
        });

        updateInterestUI();
    } catch (error) {
        interestMessage.textContent =
            "Unable to load saved interests. You can still select your topics.";
    }
}

continueBtn.addEventListener("click", async () => {
    const selected = getSelectedInterests();

    if (!selected.length) {
        interestMessage.textContent =
            "Please select at least one interest to continue.";
        return;
    }

    continueBtn.disabled = true;
    continueBtn.textContent = "Saving your interests...";
    interestMessage.textContent = "";

    try {
        await updatePreferences(selected);

        window.location.href = "index.html";

    } catch (error) {
        interestMessage.textContent = error.message;
        continueBtn.disabled = false;
        continueBtn.textContent = "Save & Continue →";
    }
});

skipBtn.addEventListener("click", () => {
    window.location.href = "index.html";
});

updateInterestUI();
loadExistingInterests();
