
(() => {
    "use strict";

    /* =========================================
       POLARIS SOCIAL - FEED
       Uses the existing Supabase client.
       Does NOT initialize Supabase again.
       ========================================= */

    // Use the existing shared Supabase client.
    // Your main script must load before this file.
    const feedSupabase = window.supabaseClient;

    if (!feedSupabase) {
        console.error(
            "Polaris Feed: Existing Supabase client not found. " +
            "Expose your initialized client as window.supabaseClient."
        );
        return;
    }

    // Private feed state
    let feedUser = null;
    let feedProfile = null;
    let postsLoading = false;
    let postsRefreshTimer = null;
    let refreshRequested = false;

    const getElement = id => document.getElementById(id);


    /* =========================================
       HELPERS
       ========================================= */

    function getInitial(username) {
        return (username || "?").trim().charAt(0).toUpperCase() || "?";
    }

    function formatPostDate(value) {
        if (!value) return "";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "";

        return date.toLocaleString([], {
            month: "short",
            day: "numeric",
            year: "numeric",
            hour: "numeric",
            minute: "2-digit"
        });
    }

    function showError(message) {
        console.error("Polaris Feed:", message);
        alert(message);
    }


    /* =========================================
       AUTHENTICATION
       ========================================= */

    async function getFeedProfile(userId) {
        if (!userId) return null;

        const { data, error } = await feedSupabase
            .from("profiles")
            .select("id, username, is_platformadmin")
            .eq("id", userId)
            .maybeSingle();

        if (error) {
            console.error("Profile loading failed:", error);
            return null;
        }

        return data;
    }

    async function updateFeedLoginUI() {
        const { data, error } =
            await feedSupabase.auth.getUser();

        if (error) {
            console.error("Authentication error:", error);
        }

        feedUser = data?.user || null;

        feedProfile = feedUser
            ? await getFeedProfile(feedUser.id)
            : null;

        const loggedInElements =
            document.querySelectorAll(".loggedInShow");

        const loggedOutElements =
            document.querySelectorAll(".loggedInHide");

        const usernameDisplay = getElement("sidebarUsername");
        const statusDisplay = getElement("sidebarStatus");
        const composerInitial = getElement("composerInitial");

        if (feedUser) {
            loggedInElements.forEach(element => {
                element.style.display = "";
            });

            loggedOutElements.forEach(element => {
                element.style.display = "none";
            });

            const username = feedProfile?.username || "User";

            if (usernameDisplay) {
                usernameDisplay.textContent = username;
            }

            if (statusDisplay) {
                statusDisplay.textContent = "Logged In";
            }

            if (composerInitial) {
                composerInitial.textContent = getInitial(username);
            }

        } else {
            loggedInElements.forEach(element => {
                element.style.display = "none";
            });

            loggedOutElements.forEach(element => {
                element.style.display = "";
            });

            if (usernameDisplay) {
                usernameDisplay.textContent = "Guest";
            }

            if (statusDisplay) {
                statusDisplay.textContent = "Logged Out";
            }

            if (composerInitial) {
                composerInitial.textContent = "?";
            }
        }
    }


    /* =========================================
       FEED EMPTY STATE
       ========================================= */

    function renderFeedMessage(message) {
        const contentArea = getElement("content");

        if (!contentArea) return;

        contentArea.replaceChildren();

        const empty = document.createElement("div");
        empty.className = "feed-empty";
        empty.textContent = message;

        contentArea.appendChild(empty);
    }


    /* =========================================
       LOAD POSTS
       ========================================= */

    async function loadPosts() {
        if (postsLoading) {
            refreshRequested = true;
            return;
        }

        const contentArea = getElement("content");

        if (!contentArea) {
            console.error("Feed content element not found.");
            return;
        }

        postsLoading = true;

        try {
            const { data: posts, error } = await feedSupabase
                .from("posts")
                .select(`
                    id,
                    user_id,
                    title,
                    content,
                    created_at,
                    profiles (
                        username
                    )
                `)
                .order("created_at", { ascending: true });

            if (error) throw error;

            if (feedUser && !feedProfile) {
                feedProfile = await getFeedProfile(feedUser.id);
            }

            const isAdmin =
                feedProfile?.is_platformadmin === true;

            contentArea.replaceChildren();

            if (!posts || posts.length === 0) {
                renderFeedMessage(
                    "No posts yet. Be the first to share something!"
                );
                return;
            }

            posts.forEach(post => {
                const article = document.createElement("article");

                article.className = "post";
                article.id = `post-${post.id}`;

                // Avatar
                const avatar = document.createElement("div");
                avatar.className = "post_avatar";

                const avatarImage = document.createElement("img");
                avatarImage.src = "CDN/User64.png";
                avatarImage.alt = "User avatar";
                avatarImage.width = 24;
                avatarImage.height = 24;

                avatar.appendChild(avatarImage);

                // Post body
                const body = document.createElement("div");
                body.className = "post_body";

                // Header
                const header = document.createElement("div");
                header.className = "post_header";

                const username = document.createElement("span");
                username.className = "post_user";
                username.textContent =
                    post.profiles?.username || "Anonymous";

                const date = document.createElement("span");
                date.className = "post_date";
                date.textContent = formatPostDate(post.created_at);

                header.append(username, date);

                // Admin delete
                if (isAdmin) {
                    const deleteButton =
                        document.createElement("button");

                    deleteButton.className = "delete_post";
                    deleteButton.type = "button";
                    deleteButton.textContent = "Delete";

                    deleteButton.addEventListener("click", () => {
                        deletePost(post.id);
                    });

                    header.appendChild(deleteButton);
                }

                // Content
                const postContent = document.createElement("div");

                postContent.className = "post_content";
                postContent.textContent =
                    post.content ?? post.title ?? "";

                body.append(header, postContent);
                article.append(avatar, body);

                contentArea.appendChild(article);
            });

        } catch (error) {
            console.error("Unable to load posts:", error);

            renderFeedMessage(
                "Unable to load posts. Please try again."
            );

        } finally {
            postsLoading = false;

            if (refreshRequested) {
                refreshRequested = false;
                loadPosts();
            }
        }
    }


    /* =========================================
       CREATE POSTS
       ========================================= */

    async function sendPost() {
        const input = getElement("messageInput");
        const button = document.querySelector(".message_button");

        if (!input) return;

        const text = input.value.trim();

        if (!text) return;

        if (!feedUser) {
            showError("You must be signed in to create a post.");
            return;
        }

        if (button) {
            button.disabled = true;
            button.textContent = "Posting...";
        }

        try {
            const { error } = await feedSupabase
                .from("posts")
                .insert({
                    user_id: feedUser.id,
                    title: text,
                    content: text,
                    created_at: new Date().toISOString()
                });

            if (error) throw error;

            input.value = "";

            await loadPosts();

            const contentArea = getElement("content");

            if (contentArea) {
                requestAnimationFrame(() => {
                    contentArea.scrollTop =
                        contentArea.scrollHeight;
                });
            }

        } catch (error) {
            console.error("Post creation failed:", error);

            showError(
                "Unable to create post:\n\n" + error.message
            );

        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Post";
            }
        }
    }


    /* =========================================
       DELETE POSTS
       ========================================= */

    async function deletePost(postId) {
        if (!feedUser) {
            showError("You must be signed in.");
            return;
        }

        const profile = await getFeedProfile(feedUser.id);

        if (!profile?.is_platformadmin) {
            showError("You do not have permission to delete posts.");
            return;
        }

        if (!confirm("Are you sure you want to delete this post?")) {
            return;
        }

        try {
            const { error } = await feedSupabase
                .from("posts")
                .delete()
                .eq("id", postId);

            if (error) throw error;

            const article = getElement(`post-${postId}`);

            if (article) {
                article.remove();
            }

            const contentArea = getElement("content");

            if (
                contentArea &&
                !contentArea.querySelector(".post")
            ) {
                renderFeedMessage("No posts yet.");
            }

        } catch (error) {
            console.error("Post deletion failed:", error);

            showError(
                "Unable to delete post:\n\n" + error.message
            );
        }
    }


    /* =========================================
       LOGOUT
       ========================================= */

    async function logout() {
        try {
            const { error } =
                await feedSupabase.auth.signOut();

            if (error) throw error;

            window.location.href = "Auth/Signin/";

        } catch (error) {
            console.error("Logout failed:", error);

            showError(
                "Unable to log out:\n\n" + error.message
            );
        }
    }


    /* =========================================
       AUTH STATE LISTENER
       ========================================= */

    feedSupabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT") {
            feedUser = null;
            feedProfile = null;

            updateFeedLoginUI().catch(console.error);

            return;
        }

        if (event === "SIGNED_IN") {
            feedUser = session?.user || null;
            feedProfile = null;

            updateFeedLoginUI()
                .then(loadPosts)
                .catch(console.error);
        }
    });


    /* =========================================
       EVENT LISTENERS
       ========================================= */

    function setupEvents() {
        const button =
            document.querySelector(".message_button");

        const input = getElement("messageInput");

        if (button) {
            button.addEventListener("click", sendPost);
        }

        if (input) {
            input.addEventListener("keydown", event => {
                if (
                    event.key === "Enter" &&
                    !event.shiftKey
                ) {
                    event.preventDefault();
                    sendPost();
                }
            });
        }
    }


    /* =========================================
       INITIALIZE
       ========================================= */

    async function initializeFeed() {
        try {
            await updateFeedLoginUI();

            await loadPosts();

            if (postsRefreshTimer) {
                clearInterval(postsRefreshTimer);
            }

            postsRefreshTimer = setInterval(() => {
                loadPosts();
            }, 10000);

        } catch (error) {
            console.error("Feed initialization failed:", error);

            renderFeedMessage(
                "Unable to initialize Polaris Feed."
            );
        }
    }


    /* =========================================
       START
       ========================================= */

    function start() {
        setupEvents();
        initializeFeed();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            start,
            { once: true }
        );
    } else {
        start();
    }

})();
