const API_BASE_URL = "http://127.0.0.1:8000/api";
const SERVER_URL = "http://127.0.0.1:8000";

function safeProfileImageURL(path) {
    if (typeof path !== "string" || !path.trim()) return null;
    try {
        const base = new URL(SERVER_URL);
        const url = new URL(path, base);
        if (!["http:", "https:"].includes(url.protocol)) return null;
        if (url.origin !== base.origin) return null;
        if (url.username || url.password) return null;
        return url.href;
    } catch {
        return null;
    }
}
const MAX_FILE_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const token = localStorage.getItem("newsphere_token");

const statusBox = document.getElementById("profileStatus");
const details = document.getElementById("profileDetails");

function logout() {
    localStorage.removeItem("newsphere_token");
    window.location.href = "login.html";
}

async function loadProfile() {
    if (!token) {
        logout();
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/users/me`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (response.status === 401) {
            logout();
            return;
        }

        if (!response.ok) {
            throw new Error("Could not load profile");
        }

        const user = await response.json();

        document.getElementById("profileName").textContent =
            user.full_name || user.username;

        document.getElementById("profileUsername").textContent =
            `Username: @${user.username}`;

        document.getElementById("profileEmail").textContent =
            `Email: ${user.email}`;

        document.getElementById("profileDate").textContent =
            `Joined: ${new Date(user.created_at).toLocaleDateString()}`;

        document.getElementById("editFullName").value =
            user.full_name || "";

        document.getElementById("editBio").value =
            user.bio || "";

        const picture = document.getElementById("profilePicture");

        if (picture && user.profile_picture) {
            picture.src = safeProfileImageURL(user.profile_picture) || "";
        }

        statusBox.hidden = true;
        details.hidden = false;

    } catch (error) {
        statusBox.textContent = error.message;
    }
}


// EDIT PROFILE
document.getElementById("saveProfile").addEventListener("click", async () => {
    const message = document.getElementById("saveMessage");

    const data = {
        full_name: document.getElementById("editFullName").value,
        bio: document.getElementById("editBio").value
    };

    try {
        const response = await fetch(`${API_BASE_URL}/users/me`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            body: JSON.stringify(data)
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Profile update failed");
        }

        document.getElementById("profileName").textContent =
            result.full_name || result.username;

        message.textContent = "Profile updated successfully!";

    } catch (error) {
        message.textContent = error.message;
    }
});


// PROFILE PICTURE PREVIEW
const fileInput = document.getElementById("pictureInput");
const picture = document.getElementById("profilePicture");
const pictureMessage = document.getElementById("pictureMessage");
const uploadButton = document.getElementById("uploadPicture");

let selectedPreviewUrl = null;

fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];

    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
        pictureMessage.textContent = "Select a JPEG, PNG or WebP image.";
        fileInput.value = "";
        return;
    }

    if (file.size > MAX_FILE_SIZE) {
        pictureMessage.textContent = "Image must be 2 MB or smaller.";
        fileInput.value = "";
        return;
    }

    if (selectedPreviewUrl) {
        URL.revokeObjectURL(selectedPreviewUrl);
    }

    selectedPreviewUrl = URL.createObjectURL(file);
    picture.src = selectedPreviewUrl;
    pictureMessage.textContent = "Preview ready. Click Upload Picture.";
});


// PROFILE PICTURE UPLOAD
uploadButton.addEventListener("click", async () => {
    const file = fileInput.files[0];

    if (!file) {
        pictureMessage.textContent = "Please select an image first.";
        return;
    }

    if (!ALLOWED_TYPES.includes(file.type) || file.size > MAX_FILE_SIZE) {
        pictureMessage.textContent = "Choose a valid image up to 2 MB.";
        return;
    }

    const formData = new FormData();
    formData.append("file", file);

    uploadButton.disabled = true;
    pictureMessage.textContent = "Uploading picture...";

    try {
        const response = await fetch(`${API_BASE_URL}/profile/picture`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`
            },
            body: formData
        });

        const result = await response.json();

        if (response.status === 401) {
            logout();
            return;
        }

        if (!response.ok) {
            throw new Error(result.detail || "Upload failed");
        }

        const uploadedPictureURL = safeProfileImageURL(result.profile_picture);
        if (uploadedPictureURL) {
            const cacheBustedURL = new URL(uploadedPictureURL);
            cacheBustedURL.searchParams.set("v", String(Date.now()));
            picture.src = cacheBustedURL.href;
        }

        fileInput.value = "";
        pictureMessage.textContent = "Picture uploaded successfully!";

        if (selectedPreviewUrl) {
            URL.revokeObjectURL(selectedPreviewUrl);
            selectedPreviewUrl = null;
        }

    } catch (error) {
        pictureMessage.textContent = error.message;
    } finally {
        uploadButton.disabled = false;
    }
});


document.getElementById("logoutButton").addEventListener("click", logout);

loadProfile();
