
"use strict";

// ==========================================
// SUPABASE CONFIGURATION
// ==========================================

const SUPABASE_URL =
    "https://paotmlgoayixvwozvohp.supabase.co";

const SUPABASE_ANON_KEY =
    "sb_publishable_XX-Ofl8fQ1JL7n6Ei6kFdw_sb5bT-xk";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true
        }
    }
);


// ==========================================
// GLOBAL STATE
// ==========================================

let isRedirecting = false;
let isCheckingSession = true;


// ==========================================
// DOM HELPERS
// ==========================================

function getElement(id) {
    return document.getElementById(id);
}

function redirectToSocial() {

    if (isRedirecting) return;

    isRedirecting = true;

    console.log("Redirecting to Polaris Social...");

    window.location.replace(
        new URL("../", window.location.href).href
    );
}


// ==========================================
// UI HELPERS
// ==========================================

function switchPage(pageId) {

    document.querySelectorAll(".auth_page").forEach(page => {
        page.classList.remove("active");
    });

    const targetPage = getElement(pageId);

    if (!targetPage) {
        console.error("Authentication page not found:", pageId);
        return;
    }

    targetPage.classList.add("active");

    clearMessage();
}


function showMessage(message, type = "error") {

    const element = getElement("authMessage");

    if (!element) {
        console.error(message);
        return;
    }

    element.textContent = message;
    element.className = "message " + type;
}


function clearMessage() {

    const element = getElement("authMessage");

    if (!element) return;

    element.textContent = "";
    element.className = "message";
}


function togglePassword(inputId, button) {

    const input = getElement(inputId);

    if (!input || !button) return;

    const showingPassword = input.type === "password";

    input.type = showingPassword ? "text" : "password";

    button.textContent = showingPassword ? "Hide" : "Show";

    button.setAttribute(
        "aria-label",
        showingPassword ? "Hide password" : "Show password"
    );
}


// ==========================================
// BUTTON HELPERS
// ==========================================

function setButtonLoading(button, loading, loadingText, defaultText) {

    if (!button) return;

    button.disabled = loading;

    button.textContent = loading ? loadingText : defaultText;

    button.setAttribute("aria-busy", String(loading));
}


// ==========================================
// SESSION CHECK
// ==========================================

async function checkExistingSession() {

    try {

        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) {
            console.error("Session check error:", error);
            return;
        }

        if (data?.session) {

            console.log("Existing Supabase session found.");

            console.log("User ID:", data.session.user.id);

            redirectToSocial();

        } else {

            console.log("No active session. User is a guest.");

        }

    } catch (err) {

        console.error("Failed to check session:", err);

    } finally {

        isCheckingSession = false;

    }
}


// ==========================================
// LOGIN
// ==========================================

const loginForm = getElement("loginForm");
const loginButton = getElement("loginButton");

if (loginForm) {

    loginForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        if (isCheckingSession || isRedirecting) return;

        clearMessage();

        const email = getElement("loginEmail")?.value.trim();
        const password = getElement("loginPassword")?.value;

        if (!email || !password) {

            showMessage("Please enter your email and password.");

            return;

        }

        setButtonLoading(
            loginButton,
            true,
            "Logging in...",
            "Sign In"
        );

        try {

            const { data, error } =
                await supabaseClient.auth.signInWithPassword({
                    email,
                    password
                });

            if (error) {

                console.error("Supabase login error:", error);

                showMessage(error.message);

                return;

            }

            if (!data?.session || !data?.user) {

                showMessage("Login failed. No session was created.");

                return;

            }

            console.log("Successfully logged in.");

            console.log("User ID:", data.user.id);

            showMessage("Successfully logged in!", "success");

            redirectToSocial();

        } catch (err) {

            console.error("Unexpected login error:", err);

            showMessage(
                "An unexpected error occurred. Please try again."
            );

        } finally {

            if (!isRedirecting) {

                setButtonLoading(
                    loginButton,
                    false,
                    "Logging in...",
                    "Sign In"
                );

            }

        }

    });

} else {

    console.warn("Login form was not found.");

}


// ==========================================
// REGISTRATION
// ==========================================

const registerForm = getElement("registerForm");
const registerButton = getElement("registerButton");

if (registerForm) {

    registerForm.addEventListener("submit", async function(event) {

        event.preventDefault();

        if (isCheckingSession || isRedirecting) return;

        clearMessage();

        const username =
            getElement("registerUsername")?.value.trim() || "";

        const email =
            getElement("registerEmail")?.value.trim() || "";

        const password =
            getElement("registerPassword")?.value || "";

        const confirmPassword =
            getElement("confirmPassword")?.value || "";

        const acceptedTerms =
            getElement("acceptTerms")?.checked || false;


        // ======================================
        // VALIDATION
        // ======================================

        if (!username) {
            showMessage("Please enter a username.");
            return;
        }

        if (username.length < 3 || username.length > 24) {
            showMessage("Username must be between 3 and 24 characters.");
            return;
        }

        if (!/^[a-zA-Z0-9_.]+$/.test(username)) {
            showMessage(
                "Username can only contain letters, numbers, underscores and periods."
            );
            return;
        }

        if (!email) {
            showMessage("Please enter your email.");
            return;
        }

        if (password.length < 6) {
            showMessage("Password must be at least 6 characters.");
            return;
        }

        if (password !== confirmPassword) {
            showMessage("Passwords do not match.");
            return;
        }

        if (!acceptedTerms) {
            showMessage("You must accept the Terms of Service.");
            return;
        }


        setButtonLoading(
            registerButton,
            true,
            "Creating Account...",
            "Create Account"
        );


        try {

            // ======================================
            // CREATE AUTH USER
            // ======================================

            const { data, error } =
                await supabaseClient.auth.signUp({

                    email,
                    password,

                    options: {
                        data: {
                            username: username
                        }
                    }

                });


            if (error) {

                console.error("Signup error:", error);

                showMessage(error.message);

                return;

            }


            if (!data?.user) {

                showMessage("Unable to create account.");

                return;

            }


            // ======================================
            // CHECK EXISTING ACCOUNT RESPONSE
            // ======================================

            if (
                !data.session &&
                Array.isArray(data.user.identities) &&
                data.user.identities.length === 0
            ) {

                showMessage(
                    "If an account can be created with this email, you will receive a confirmation email.",
                    "success"
                );

                return;

            }


            // ======================================
            // CREATE PROFILE
            // ======================================

            // If email confirmation is enabled, a database
            // trigger should create the profile after signup.
            //
            // If an active session exists, create or update
            // the profile from the authenticated client.

            if (data.session) {

                const { error: profileError } =
                    await supabaseClient
                        .from("profiles")
                        .upsert(
                            {
                                id: data.user.id,
                                username: username,
                                is_platformadmin: false
                            },
                            {
                                onConflict: "id",
                                ignoreDuplicates: true
                            }
                        );


                if (profileError) {

                    console.error(
                        "Profile creation error:",
                        profileError
                    );

                    showMessage(
                        "Your account was created, but your profile could not be created. Please contact support."
                    );

                    return;

                }

            }


            // ======================================
            // SUCCESS
            // ======================================

            console.log("Account successfully created.");

            console.log("User ID:", data.user.id);


            if (data.session) {

                showMessage(
                    "Account created successfully!",
                    "success"
                );

                redirectToSocial();

            } else {

                showMessage(
                    "Account created! Please check your email to confirm your account.",
                    "success"
                );

            }


        } catch (err) {

            console.error("Unexpected signup error:", err);

            showMessage(
                "Something went wrong. Please try again."
            );

        } finally {

            if (!isRedirecting) {

                setButtonLoading(
                    registerButton,
                    false,
                    "Creating Account...",
                    "Create Account"
                );

            }

        }

    });

} else {

    console.warn("Registration form was not found.");

}


// ==========================================
// FORGOT PASSWORD
// ==========================================

async function forgotPassword(event) {

    event.preventDefault();

    if (isRedirecting) return;

    clearMessage();

    const email =
        getElement("loginEmail")?.value.trim() || "";

    if (!email) {

        showMessage("Please enter your email address first.");

        return;

    }

    try {

        const redirectUrl =
            new URL("../", window.location.href).href;

        const { error } =
            await supabaseClient.auth.resetPasswordForEmail(
                email,
                {
                    redirectTo: redirectUrl
                }
            );

        if (error) {

            console.error("Password recovery error:", error);

            showMessage(error.message);

            return;

        }

        showMessage(
            "If an account exists with this email, a password recovery email will be sent.",
            "success"
        );

    } catch (err) {

        console.error("Recovery error:", err);

        showMessage(
            "Unable to send recovery email. Please try again."
        );

    }

}


// ==========================================
// AUTH STATE LISTENER
// ==========================================

supabaseClient.auth.onAuthStateChange((event, session) => {

    console.log("Authentication event:", event);

    if (
        event === "SIGNED_IN" &&
        session &&
        !isCheckingSession
    ) {

        console.log("User authenticated:", session.user.id);

    }

});


// ==========================================
// INITIALIZE
// ==========================================

document.addEventListener("DOMContentLoaded", function() {

    console.log("Polaris Social Authentication initialized.");

    checkExistingSession();

});
