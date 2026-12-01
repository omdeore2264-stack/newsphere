
const AUTH_API = "http://127.0.0.1:8000/api/auth";

const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");

function showMessage(message, success = false) {
    const element = document.getElementById("message");
    element.textContent = message;
    element.style.color = success ? "#16834a" : "#d04444";
}

// SIGNUP
if (signupForm) {
    signupForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const button = document.getElementById("submitBtn");
        button.disabled = true;
        button.textContent = "Creating account...";

        const data = {
            full_name: document.getElementById("fullName").value.trim(),
            username: document.getElementById("username").value.trim(),
            email: document.getElementById("email").value.trim(),
            password: document.getElementById("password").value
        };

        try {
            const registerResponse = await fetch(`${AUTH_API}/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });

            const registerResult = await registerResponse.json();

            if (!registerResponse.ok) {
                throw new Error(registerResult.detail || "Registration failed");
            }

            button.textContent = "Signing you in...";

            const loginResponse = await fetch(`${AUTH_API}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    email: data.email,
                    password: data.password
                })
            });

            const loginResult = await loginResponse.json();

            if (!loginResponse.ok) {
                throw new Error(
                    "Account created, but automatic login failed. Please login manually."
                );
            }

            localStorage.setItem("newsphere_token", loginResult.access_token);

            // Signup should NOT trigger the 3D welcome animation
            sessionStorage.removeItem("showNewsSphereWelcome");

            showMessage("Account created! Welcome to NewsSphere.", true);

            window.location.href = "interests.html";

        } catch (error) {
            showMessage(error.message);
            button.disabled = false;
            button.textContent = "Create Account";
        }
    });
}

// LOGIN
if (loginForm) {
    loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const button = document.getElementById("submitBtn");
        button.disabled = true;
        button.textContent = "Logging in...";

        const data = {
            email: document.getElementById("email").value.trim(),
            password: document.getElementById("password").value
        };

        try {
            const response = await fetch(`${AUTH_API}/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(data)
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.detail || "Login failed");
            }

            localStorage.setItem("newsphere_token", result.access_token);

            // Show welcome animation only after successful manual login
            sessionStorage.setItem("showNewsSphereWelcome", "true");

            showMessage("Login successful! Redirecting...", true);

            setTimeout(() => {
                window.location.href = "index.html";
            }, 800);

        } catch (error) {
            showMessage(error.message);
        } finally {
            button.disabled = false;
            button.textContent = "Login";
        }
    });
}
