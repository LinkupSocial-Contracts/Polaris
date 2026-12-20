
"use strict";

const PolarisFeed = (() => {

    // =====================================
    // CONFIGURATION
    // =====================================

    const supabase = window.supabaseClient;

    const MAX_IMAGES = 10;
    const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

    if (!supabase) {
        console.error("[Polaris Feed] Supabase client not found.");
        return {};
    }

    const root = document.getElementById("feed");

    if (!root) {
        console.error("[Polaris Feed] Feed section not found.");
        return {};
    }

    // =====================================
    // STATE
    // =====================================

    let currentUser = null;
    let currentProfile = null;
    let selectedImages = [];
    let initialized = false;

    // =====================================
    // ELEMENTS
    // =====================================

    const $ = id => root.querySelector(`#${id}`);

    const elements = {
        username: $("feedCreatorUsername"),
        avatar: $("feedCreatorAvatar"),
        content: $("feedPostContent"),
        imageUpload: $("feedImageUpload"),
        previews: $("feedImagePreviews"),
        imageCount: $("feedImageCount"),
        postButton: $("feedPostButton"),
        status: $("feedUploadStatus"),
        posts: $("feedPostsContainer"),
        refresh: $("feedRefresh")
    };

    // =====================================
    // INITIALIZATION
    // =====================================

    async function initialize() {
        if (initialized) return;
        initialized = true;

        registerEvents();

        const {
            data: { session },
            error
        } = await supabase.auth.getSession();

        if (error) {
            console.error("[Polaris Feed] Session error:", error);
        }

        if (!session) {
            setStatus("Please sign in to create posts.");
            elements.posts.textContent =
                "Please sign in to view the feed.";

            elements.postButton.disabled = true;
            return;
        }

        currentUser = session.user;

        await loadProfile();
        await loadPosts();
    }

    function registerEvents() {
        elements.imageUpload.addEventListener(
            "change",
            handleImageSelection
        );

        elements.postButton.addEventListener(
            "click",
            createPost
        );

        elements.refresh.addEventListener(
            "click",
            loadPosts
        );
    }

    // =====================================
    // PROFILE
    // =====================================

    async function loadProfile() {
        const { data, error } = await supabase
            .from("profiles")
            .select("id, username")
            .eq("id", currentUser.id)
            .single();

        if (error) {
            console.error("[Polaris Feed] Profile error:", error);
            return;
        }

        currentProfile = data;

        const username = data.username || "User";
        const initial = username.charAt(0).toUpperCase();

        elements.username.textContent = username;
        elements.avatar.textContent = initial;
    }

    // =====================================
    // IMAGE UPLOAD
    // =====================================

    async function handleImageSelection(event) {
        const files = Array.from(event.target.files || []);

        event.target.value = "";

        const available = MAX_IMAGES - selectedImages.length;

        if (available <= 0) {
            setStatus("Maximum of 10 images reached.");
            return;
        }

        const filesToProcess = files.slice(0, available);

        for (const file of filesToProcess) {

            if (!file.type.startsWith("image/")) {
                setStatus(`${file.name} is not a valid image.`);
                continue;
            }

            if (file.size > MAX_IMAGE_SIZE) {
                setStatus(`${file.name} exceeds the 5 MB limit.`);
                continue;
            }

            try {
                const base64 = await convertToBase64(file);

                selectedImages.push({
                    name: file.name,
                    data: base64
                });

                renderPreviews();

            } catch (error) {
                console.error("[Polaris Feed] Image error:", error);
                setStatus(`Unable to load ${file.name}.`);
            }
        }

        if (files.length > available) {
            setStatus(`Only ${available} additional images were accepted.`);
        } else {
            setStatus("");
        }
    }

    function convertToBase64(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error);

            reader.readAsDataURL(file);
        });
    }

    // =====================================
    // IMAGE PREVIEWS
    // =====================================

    function renderPreviews() {
        elements.previews.replaceChildren();

        selectedImages.forEach((image, index) => {
            const wrapper = document.createElement("div");
            wrapper.className = "feed-image-preview";

            const img = document.createElement("img");
            img.src = image.data;
            img.alt = image.name;

            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "feed-remove-image";
            remove.textContent = "×";
            remove.title = "Remove image";

            remove.addEventListener("click", () => {
                selectedImages.splice(index, 1);
                renderPreviews();
            });

            wrapper.append(img, remove);
            elements.previews.appendChild(wrapper);
        });

        elements.imageCount.textContent =
            `${selectedImages.length} / ${MAX_IMAGES} images`;
    }

    // =====================================
    // CREATE POST
    // =====================================

    async function createPost() {
        if (!currentUser) {
            setStatus("You must be signed in.");
            return;
        }

        const content = elements.content.value.trim();

        if (!content && selectedImages.length === 0) {
            setStatus("Write something or add an image.");
            return;
        }

        elements.postButton.disabled = true;
        elements.postButton.textContent = "Posting...";

        setStatus("Publishing your post...");

        try {
            // Store Base64 images as a JSON string array.
            const imageJSON = JSON.stringify(
                selectedImages.map(image => image.data)
            );

            const { error } = await supabase
                .from("feed")
                .insert({
                    user_id: currentUser.id,
                    title: content,
                    content: content,
                    url: imageJSON,
                    created_at: new Date().toISOString()
                });

            if (error) throw error;

            // Clear the creator after successful posting.
            elements.content.value = "";
            selectedImages = [];

            renderPreviews();

            setStatus("Post published successfully!");

            await loadPosts();

        } catch (error) {
            console.error("[Polaris Feed] Post error:", error);
            setStatus(error.message || "Unable to publish post.");

        } finally {
            elements.postButton.disabled = false;
            elements.postButton.textContent = "Post";
        }
    }

    // =====================================
    // LOAD POSTS
    // =====================================

    async function loadPosts() {
        elements.posts.innerHTML =
            '<div class="feed-loading">Loading posts...</div>';

        try {
            const { data: posts, error } = await supabase
                .from("feed")
                .select("id, user_id, title, content, url, created_at")
                .order("created_at", { ascending: false });

            if (error) throw error;

            if (!posts || posts.length === 0) {
                elements.posts.innerHTML =
                    '<div class="feed-empty">No posts yet. Be the first to post!</div>';
                return;
            }

            // Retrieve all post authors in one query.
            const userIds = [
                ...new Set(posts.map(post => post.user_id))
            ];

            const { data: profiles, error: profileError } =
                await supabase
                    .from("profiles")
                    .select("id, username")
                    .in("id", userIds);

            if (profileError) throw profileError;

            const profileMap = new Map(
                (profiles || []).map(profile => [
                    profile.id,
                    profile.username
                ])
            );

            elements.posts.replaceChildren();

            posts.forEach(post => {
                const username =
                    profileMap.get(post.user_id) || "Unknown User";

                elements.posts.appendChild(
                    createPostElement(post, username)
                );
            });

        } catch (error) {
            console.error("[Polaris Feed] Loading error:", error);

            elements.posts.textContent =
                "Unable to load posts.";
        }
    }

    // =====================================
    // POST ELEMENT
    // =====================================

    function createPostElement(post, username) {
        const card = document.createElement("article");
        card.className = "feed-post";

        // Header
        const header = document.createElement("div");
        header.className = "feed-post-header";

        const author = document.createElement("div");
        author.className = "feed-post-author";

        const avatar = document.createElement("div");
        avatar.className = "feed-avatar";
        avatar.textContent = username.charAt(0).toUpperCase();

        const details = document.createElement("div");
        details.className = "feed-post-author-details";

        const name = document.createElement("strong");
        name.textContent = username;

        const date = document.createElement("small");
        date.textContent = formatDate(post.created_at);

        details.append(name, date);
        author.append(avatar, details);
        header.appendChild(author);

        // Delete button for the post owner.
        if (post.user_id === currentUser?.id) {
            const deleteButton = document.createElement("button");

            deleteButton.className = "feed-delete-post";
            deleteButton.type = "button";
            deleteButton.textContent = "Delete";

            deleteButton.addEventListener("click", () => {
                deletePost(post.id);
            });

            header.appendChild(deleteButton);
        }

        card.appendChild(header);

        // Text
        const content = document.createElement("div");
        content.className = "feed-post-content";
        content.textContent = post.content || post.title || "";

        if (content.textContent) {
            card.appendChild(content);
        }

        // Images
        const images = parseImages(post.url).filter(
            image => typeof image === "string" &&
                image.startsWith("data:image/")
        );

        if (images.length > 0) {
            const imageContainer = document.createElement("div");

            imageContainer.className = "feed-post-images";

            if (images.length === 1) {
                imageContainer.classList.add("single");
            }

            images.forEach(imageData => {
                const img = document.createElement("img");

                img.src = imageData;
                img.alt = "Post image";
                img.loading = "lazy";

                img.addEventListener("click", () => {
                    openImageViewer(imageData);
                });

                imageContainer.appendChild(img);
            });

            card.appendChild(imageContainer);
        }

        // Footer
        const footer = document.createElement("div");
        footer.className = "feed-post-footer";
        footer.textContent = "Polaris Social";

        card.appendChild(footer);

        return card;
    }

    // =====================================
    // IMAGE LIGHTBOX
    // =====================================
    let imageViewer = null;
    let previousFocus = null;
    function openImageViewer(imageData) {
        if (typeof imageData !== "string" || !imageData.startsWith("data:image/")) return;
        closeImageViewer();
        previousFocus = document.activeElement;
        const overlay = document.createElement("div");
        overlay.className = "polaris-image-viewer";
        overlay.setAttribute("role", "dialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-label", "Post image preview");
        overlay.tabIndex = -1;
        const panel = document.createElement("div");
        panel.className = "polaris-image-viewer-panel";
        const toolbar = document.createElement("div");
        toolbar.className = "polaris-image-viewer-toolbar";
        const download = document.createElement("a");
        download.className = "polaris-image-viewer-download";
        download.textContent = "Download image";
        download.href = imageData;
        const mime = imageData.slice(5, imageData.indexOf(";"));
        const ext = {"image/png":"png", "image/jpeg":"jpg", "image/webp":"webp", "image/gif":"gif"}[mime] || "png";
        download.download = `polaris-image.${ext}`;
        const close = document.createElement("button");
        close.type = "button";
        close.className = "polaris-image-viewer-close";
        close.textContent = "Close ✕";
        close.addEventListener("click", closeImageViewer);
        toolbar.append(download, close);
        const image = document.createElement("img");
        image.src = imageData;
        image.alt = "Expanded post image";
        panel.append(toolbar, image);
        overlay.appendChild(panel);
        overlay.addEventListener("click", event => {
            if (event.target === overlay) closeImageViewer();
        });
        overlay.addEventListener("keydown", event => {
            if (event.key === "Escape") { event.preventDefault(); closeImageViewer(); }
            if (event.key === "Tab") {
                const controls = [download, close];
                const index = controls.indexOf(document.activeElement);
                if (event.shiftKey && index <= 0) { event.preventDefault(); close.focus(); }
                else if (!event.shiftKey && index === controls.length - 1) { event.preventDefault(); download.focus(); }
            }
        });
        document.body.appendChild(overlay);
        imageViewer = overlay;
        close.focus();
    }
    function closeImageViewer() {
        if (!imageViewer) return;
        imageViewer.remove();
        imageViewer = null;
        if (previousFocus && previousFocus.isConnected) previousFocus.focus();
        previousFocus = null;
    }

    // =====================================
    // IMAGE PARSING
    // =====================================

    function parseImages(value) {
        if (!value) return [];

        try {
            const parsed = JSON.parse(value);

            if (Array.isArray(parsed)) return parsed;
            if (typeof parsed === "string") return [parsed];

        } catch {
            return [];
        }

        return [];
    }

    // =====================================
    // DELETE POST
    // =====================================

    async function deletePost(postId) {
        if (!currentUser) return;

        if (!confirm("Are you sure you want to delete this post?")) {
            return;
        }

        try {
            const { error } = await supabase
                .from("feed")
                .delete()
                .eq("id", postId)
                .eq("user_id", currentUser.id);

            if (error) throw error;

            await loadPosts();

        } catch (error) {
            console.error("[Polaris Feed] Delete error:", error);
            alert("Unable to delete post.");
        }
    }

    // =====================================
    // UTILITIES
    // =====================================

    function formatDate(value) {
        if (!value) return "";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) return "";

        return date.toLocaleString([], {
            dateStyle: "medium",
            timeStyle: "short"
        });
    }

    function setStatus(message) {
        elements.status.textContent = message;
    }

    // =====================================
    // PUBLIC API
    // =====================================

    return {
        initialize,
        loadPosts,
        createPost
    };

})();

// Start the feed.
PolarisFeed.initialize();
