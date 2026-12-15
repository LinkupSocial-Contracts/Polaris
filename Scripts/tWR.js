"use strict";

/* =========================================================
   POLARIS SOCIAL
   Main Application / Supabase / Messaging / Posts / TopBar
   Image-capable Feed is handled separately by Feed.js.
   ========================================================= */


/* =========================================================
   SUPABASE INITIALIZATION
   ========================================================= */

const SUPABASE_URL =
    "https://paotmlgoayixvwozvohp.supabase.co";

const SUPABASE_ANON_KEY =
    "sb_publishable_XX-Ofl8fQ1JL7n6Ei6kFdw_sb5bT-xk";

if (!window.supabase) {
    throw new Error("Supabase JS failed to load.");
}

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

window.supabaseClient = supabaseClient;


/* =========================================================
   DOM HELPERS
   ========================================================= */

const $ = id => document.getElementById(id);

const $$ = selector =>
    Array.from(document.querySelectorAll(selector));


/* =========================================================
   APPLICATION STATE
   ========================================================= */

let currentUser = null;
let currentProfile = null;

let selectedFriend = null;
let friends = [];

let realtimeChannel = null;

let noticeTimer = null;
let messageLoadVersion = 0;
let authLoadVersion = 0;

let feedUser = null;
let feedProfile = null;

let postsLoading = false;
let postsRefreshTimer = null;
let refreshRequested = false;

let initialized = false;


/* =========================================================
   GENERAL HELPERS
   ========================================================= */

function getInitial(username) {
    return (
        (username || "?")
            .trim()
            .charAt(0)
            .toUpperCase() || "?"
    );
}


function formatTime(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
    });
}


function formatPostDate(value) {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleString([], {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit"
    });
}


function getDateKey(date) {
    return [
        date.getFullYear(),
        date.getMonth(),
        date.getDate()
    ].join("-");
}


function showNotice(message, isError = false) {
    const notice = $("notice");

    if (!notice) {
        console.log(message);
        return;
    }

    notice.textContent = message;
    notice.classList.toggle("error", isError);
    notice.hidden = false;

    clearTimeout(noticeTimer);

    noticeTimer = setTimeout(() => {
        notice.hidden = true;
    }, 6000);
}


/* =========================================================
   PROFILE MANAGEMENT
   Uses profiles.onl
   ========================================================= */

async function getProfile(userId) {
    if (!userId) return null;

    const { data, error } = await supabaseClient
        .from("profiles")
        .select(
            "id, username, friends, onl, is_platformadmin"
        )
        .eq("id", userId)
        .maybeSingle();

    if (error) {
        console.error("Profile loading failed:", error);
        throw error;
    }

    return data;
}


/* =========================================================
   TOPBAR USER MANAGEMENT
   ========================================================= */

async function updateTopbarUser(user = currentUser) {
    const usernameElement = $("topbarUsername");
    const avatarElement = $("topbarAvatar");
    const statusElement = $("topbarUserStatus");
    const indicator = $("topbarOnlineIndicator");

    if (!user) {
        if (usernameElement) {
            usernameElement.textContent = "Guest";
        }

        if (avatarElement) {
            avatarElement.textContent = "?";
        }

        if (statusElement) {
            statusElement.textContent = "Logged Out";
        }

        if (indicator) {
            indicator.classList.remove("online");
            indicator.classList.add("offline");
        }

        return;
    }

    try {
        let profile = null;

        if (currentProfile?.id === user.id) {
            profile = currentProfile;
        } else {
            profile = await getProfile(user.id);
        }

        if (currentUser?.id !== user.id) {
            return;
        }

        currentProfile = profile;

        const username = profile?.username || "User";

        if (usernameElement) {
            usernameElement.textContent = username;
        }

        if (avatarElement) {
            avatarElement.textContent = getInitial(username);
        }

        if (statusElement) {
            statusElement.textContent = "Logged In";
        }

        if (indicator) {
            indicator.classList.toggle(
                "online",
                profile?.onl === true
            );

            indicator.classList.toggle(
                "offline",
                profile?.onl !== true
            );
        }

    } catch (error) {
        console.error("TopBar loading failed:", error);

        if (usernameElement) {
            usernameElement.textContent = "User";
        }

        if (avatarElement) {
            avatarElement.textContent = "?";
        }

        if (statusElement) {
            statusElement.textContent = "Logged In";
        }
    }
}


/* =========================================================
   AUTHENTICATION UI
   ========================================================= */

async function updateAuthenticationUI() {
    feedUser = currentUser;
    feedProfile = currentProfile;

    const loggedInElements =
        $$(".loggedInShow");

    const loggedOutElements =
        $$(".loggedInHide");

    const usernameDisplay = $("sidebarUsername");
    const statusDisplay = $("sidebarStatus");
    const composerInitial = $("composerInitial");

    const feedCreatorUsername = $("feedCreatorUsername");
    const feedCreatorAvatar = $("feedCreatorAvatar");

    if (currentUser) {
        loggedInElements.forEach(element => {
            element.style.display = "";
        });

        loggedOutElements.forEach(element => {
            element.style.display = "none";
        });

        const username =
            currentProfile?.username || "User";

        if (usernameDisplay) {
            usernameDisplay.textContent = username;
        }

        if (statusDisplay) {
            statusDisplay.textContent = "Logged In";
        }

        if (composerInitial) {
            composerInitial.textContent =
                getInitial(username);
        }

        if (feedCreatorUsername) {
            feedCreatorUsername.textContent = username;
        }

        if (feedCreatorAvatar) {
            feedCreatorAvatar.textContent =
                getInitial(username);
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

        if (feedCreatorUsername) {
            feedCreatorUsername.textContent = "Guest";
        }

        if (feedCreatorAvatar) {
            feedCreatorAvatar.textContent = "?";
        }
    }

    await updateTopbarUser(currentUser);
}


/* =========================================================
   PAGE NAVIGATION
   ========================================================= */

const topbarPages = {
    feed: {
        title: "Community Feed",
        subtitle: "Welcome back to Polaris Social"
    },

    messages: {
        title: "Messages",
        subtitle: "Stay connected with your community"
    },

    home: {
        title: "Welcome",
        subtitle: "Your Polaris Social dashboard"
    }
};


function updateTopbar(pageId) {
    const data = topbarPages[pageId];

    if (!data) return;

    const title = $("topbarPageTitle");
    const subtitle = $("topbarPageSubtitle");

    if (title) {
        title.textContent = data.title;
    }

    if (subtitle) {
        subtitle.textContent = data.subtitle;
    }
}


function navigateTo(pageId, button = null) {
    if (!pageId) return;

    pageId = String(pageId)
        .trim()
        .replace(/^#/, "");

    const target = $(pageId);

    if (!target) {
        console.error(
            "Polaris: Page not found:",
            pageId
        );
        return;
    }

    if (!target.classList.contains("app-page")) {
        console.error(
            `Polaris: "${pageId}" does not have the app-page class.`
        );
        return;
    }

    $$(".app-page").forEach(page => {
        page.classList.remove("active");
        page.classList.remove("page-animate");
        page.style.display = "none";
    });

    target.hidden = false;
    target.style.display = "block";
    target.classList.add("active");

    void target.offsetWidth;

    target.classList.add("page-animate");

    $$(".sidebar-button").forEach(item => {
        item.classList.remove("active");
        item.classList.remove("selected");
    });

    if (!button) {
        button = document.querySelector(
            `.sidebar-button[data-page="${pageId}"],
             .sidebar-button[data-target="${pageId}"]`
        );
    }

    if (button) {
        button.classList.add("active");
    }

    updateTopbar(pageId);

    if (pageId === "feed") {
        loadPosts();
    }

    if (pageId === "messages") {
        loadFriends().catch(error => {
            console.error(
                "Unable to load conversations:",
                error
            );

            showNotice(
                "Unable to load conversations: " + error.message,
                true
            );
        });
    }

    document.dispatchEvent(
        new CustomEvent("polaris:navigate", {
            detail: { pageId }
        })
    );

    console.log("Polaris navigation:", pageId);
}


window.navigateTo = navigateTo;
window.updateTopbar = updateTopbar;


/* =========================================================
   NAVIGATION EVENT HANDLERS
   ========================================================= */

function initializePageNavigation() {
    if (
        document.body.dataset.navigationBound === "true"
    ) {
        return;
    }

    document.body.dataset.navigationBound = "true";

    document.addEventListener("click", event => {
        const button = event.target.closest(
            ".sidebar-button"
        );

        if (!button) return;

        const pageId =
            button.dataset.page ||
            button.dataset.target;

        if (!pageId) return;

        event.preventDefault();

        navigateTo(pageId, button);
    });
}


/* =========================================================
   MESSAGING - LAYOUT FIX
   Adds scoped CSS so messages stack correctly.
   ========================================================= */

function initializeMessagingLayout() {
    if ($("polarisMessagingLayout")) {
        return;
    }

    const style = document.createElement("style");

    style.id = "polarisMessagingLayout";

    style.textContent = `
        #messages #messages-app {
            display: flex;
            width: 100%;
            height: 100%;
            min-height: 0;
            overflow: hidden;
        }

        #messages .chat-panel {
            display: flex;
            flex: 1;
            flex-direction: column;
            min-width: 0;
            min-height: 0;
            overflow: hidden;
        }

        #messages .messages-scroll {
            display: flex;
            flex: 1;
            flex-direction: column;
            min-height: 0;
            overflow-y: auto;
            padding: 18px 24px;
        }

        #messages .messages-list {
            display: flex;
            flex-direction: column;
            justify-content: flex-start;
            align-items: stretch;
            gap: 10px;
            width: 100%;
            min-height: min-content;
            margin-top: auto;
        }

        #messages .message-row {
            display: flex;
            align-items: flex-end;
            gap: 8px;
            width: 100%;
            margin: 0;
            flex: 0 0 auto;
        }

        #messages .message-row.sent {
            justify-content: flex-end;
        }

        #messages .message-row.received {
            justify-content: flex-start;
        }

        #messages .message-bubble {
            display: block;
            width: fit-content;
            max-width: min(75%, 650px);
            padding: 12px 15px;
            border-radius: 14px;
            overflow-wrap: anywhere;
            white-space: pre-wrap;
            line-height: 1.45;
        }

        #messages .message-row.sent .message-bubble {
            border-bottom-right-radius: 5px;
        }

        #messages .message-row.received .message-bubble {
            border-bottom-left-radius: 5px;
        }

        #messages .message-time {
            flex: 0 0 auto;
            font-size: 10px;
            opacity: 0.55;
            padding-bottom: 3px;
        }

        #messages .message-date-separator {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 12px;
            width: 100%;
            margin: 16px 0 12px;
            flex: 0 0 auto;
            font-size: 11px;
            color: #9299a8;
        }

        #messages .message-date-separator::before,
        #messages .message-date-separator::after {
            content: "";
            height: 1px;
            flex: 1;
            background: rgba(255,255,255,0.10);
        }

        #messages .empty-chat {
            margin: auto;
            text-align: center;
            color: #a0a6b4;
        }

        #messages .composer {
            display: flex;
            align-items: center;
            gap: 10px;
            flex: 0 0 auto;
            width: 100%;
            padding: 12px 16px;
            box-sizing: border-box;
        }

        #messages .message-input {
            flex: 1;
            min-width: 0;
        }

        #messages .messages-scroll::-webkit-scrollbar {
            width: 7px;
        }

        #messages .messages-scroll::-webkit-scrollbar-thumb {
            background: #454954;
            border-radius: 10px;
        }

        #messages .messages-scroll::-webkit-scrollbar-track {
            background: transparent;
        }

        #messages [hidden] {
            display: none !important;
        }
    `;

    document.head.appendChild(style);
}


/* =========================================================
   MESSAGING - COMPOSER
   ========================================================= */

function setComposerEnabled(enabled) {
    const input = $("messageInput");
    const button = $("sendButton");

    if (input) {
        input.disabled = !enabled;

        input.placeholder = enabled
            ? "Write a message..."
            : "Select a conversation first...";
    }

    if (button) {
        button.disabled = !enabled;
    }
}


/* =========================================================
   MESSAGING - CONVERSATION LIST
   ========================================================= */

function renderConversationList() {
    const list = $("conversationList");

    if (!list) return;

    const searchInput = $("searchInput");

    const query = searchInput
        ? searchInput.value.trim().toLowerCase()
        : "";

    list.replaceChildren();

    const filtered = friends.filter(friend =>
        (friend.username || "")
            .toLowerCase()
            .includes(query)
    );

    if (!filtered.length) {
        const empty = document.createElement("div");

        empty.className = "no-conversations";

        empty.textContent = friends.length
            ? "No matching conversations."
            : "No friends found.";

        list.appendChild(empty);
    }

    for (const friend of filtered) {
        const button = document.createElement("button");

        button.type = "button";
        button.className = "conversation-item";

        button.classList.toggle(
            "active",
            selectedFriend?.id === friend.id
        );

        const avatar = document.createElement("div");

        avatar.className = "avatar";
        avatar.textContent = getInitial(friend.username);

        const status = document.createElement("span");

        status.className = "avatar-status";

        status.classList.toggle(
            "online",
            friend.onl === true
        );

        status.classList.toggle(
            "offline",
            friend.onl !== true
        );

        avatar.appendChild(status);

        const details = document.createElement("div");

        details.className = "conversation-details";

        const name = document.createElement("div");

        name.className = "conversation-name";
        name.textContent =
            friend.username || "Unknown user";

        const preview = document.createElement("div");

        preview.className = "conversation-preview";
        preview.textContent =
            friend.recentMessage || "No messages yet";

        details.append(name, preview);

        button.append(avatar, details);

        button.addEventListener("click", () => {
            openConversation(friend);
        });

        list.appendChild(button);
    }

    const count = $("conversationCount");

    if (count) {
        count.textContent =
            `${friends.length} Conversation${friends.length === 1 ? "" : "s"}`;
    }
}


/* =========================================================
   MESSAGING - LATEST MESSAGES
   Uses direct_messages.content
   ========================================================= */

async function getLatestMessages(friendIds) {
    if (!currentUser) return new Map();

    const columns =
        "id,sender_id,recipient_id,content,created_at";

    const [sentResult, receivedResult] =
        await Promise.all([
            supabaseClient
                .from("direct_messages")
                .select(columns)
                .eq("sender_id", currentUser.id)
                .order("created_at", {
                    ascending: false
                }),

            supabaseClient
                .from("direct_messages")
                .select(columns)
                .eq("recipient_id", currentUser.id)
                .order("created_at", {
                    ascending: false
                })
        ]);

    if (sentResult.error) {
        throw sentResult.error;
    }

    if (receivedResult.error) {
        throw receivedResult.error;
    }

    const latestByFriend = new Map();

    const allMessages = [
        ...(sentResult.data || []),
        ...(receivedResult.data || [])
    ];

    for (const message of allMessages) {
        const friendId =
            message.sender_id === currentUser.id
                ? message.recipient_id
                : message.sender_id;

        if (!friendIds.has(friendId)) {
            continue;
        }

        const previous = latestByFriend.get(friendId);

        if (
            !previous ||
            new Date(message.created_at) >
            new Date(previous.created_at)
        ) {
            latestByFriend.set(friendId, message);
        }
    }

    return latestByFriend;
}


/* =========================================================
   MESSAGING - LOAD FRIENDS
   Uses profiles.friends
   ========================================================= */

async function loadFriends() {
    if (!currentUser) {
        friends = [];
        selectedFriend = null;

        renderConversationList();
        setComposerEnabled(false);

        return;
    }

    const userId = currentUser.id;
    const list = $("conversationList");

    if (list) {
        list.innerHTML =
            '<div class="loading">Loading conversations...</div>';
    }

    const profile =
        currentProfile || await getProfile(userId);

    if (
        !profile ||
        currentUser?.id !== userId
    ) {
        return;
    }

    currentProfile = profile;

    const friendUsernames = Array.isArray(profile.friends)
        ? [...new Set(
            profile.friends.filter(
                value =>
                    typeof value === "string" &&
                    value.trim()
            )
        )]
        : [];

    if (!friendUsernames.length) {
        friends = [];
        selectedFriend = null;

        messageLoadVersion++;

        if (realtimeChannel) {
            supabaseClient.removeChannel(realtimeChannel);
            realtimeChannel = null;
        }

        renderConversationList();
        setComposerEnabled(false);

        if ($("headerName")) {
            $("headerName").textContent =
                "Select a conversation";
        }

        if ($("headerAvatar")) {
            $("headerAvatar").textContent = "?";
        }

        if ($("headerStatus")) {
            $("headerStatus").textContent = "";
        }

        if ($("messagesList")) {
            $("messagesList").replaceChildren();
            $("messagesList").hidden = true;
        }

        if ($("emptyChat")) {
            $("emptyChat").hidden = false;
        }

        return;
    }

    const friendResult = await supabaseClient
        .from("profiles")
        .select("id,username,onl")
        .in("username", friendUsernames);

    if (friendResult.error) {
        throw friendResult.error;
    }

    if (currentUser?.id !== userId) {
        return;
    }

    const profiles = friendResult.data || [];

    const friendIds = new Set(
        profiles.map(friend => friend.id)
    );

    const latestMessages =
        await getLatestMessages(friendIds);

    friends = profiles.map(friend => {
        const latest = latestMessages.get(friend.id);

        return {
            ...friend,

            recentMessage: latest?.content || "",

            lastActivity: latest?.created_at
                ? new Date(latest.created_at).getTime()
                : 0
        };
    });

    friends.sort(
        (a, b) => b.lastActivity - a.lastActivity
    );

    if (selectedFriend) {
        selectedFriend =
            friends.find(
                friend => friend.id === selectedFriend.id
            ) || null;
    }

    renderConversationList();

    if (selectedFriend) {
        const updatedFriend = selectedFriend;

        setHeader(updatedFriend);
        setComposerEnabled(true);

    } else {
        setComposerEnabled(false);
    }
}


/* =========================================================
   MESSAGING - OPEN CONVERSATION
   ========================================================= */

async function openConversation(friend) {
    if (!friend?.id) return;

    selectedFriend = friend;

    // Invalidate any previous message request.
    messageLoadVersion++;

    setHeader(friend);
    setComposerEnabled(true);

    renderConversationList();

    const emptyChat = $("emptyChat");
    const messagesList = $("messagesList");

    if (emptyChat) {
        emptyChat.hidden = true;
    }

    if (messagesList) {
        messagesList.replaceChildren();
        messagesList.hidden = false;
    }

    await loadMessages();

    if (selectedFriend?.id === friend.id) {
        subscribeToMessages();
    }

    const input = $("messageInput");

    if (input) {
        input.focus();
    }
}


/* =========================================================
   MESSAGING - HEADER
   ========================================================= */

function setHeader(friend) {
    if (!friend) return;

    const avatar = $("headerAvatar");
    const name = $("headerName");
    const status = $("headerStatus");

    if (avatar) {
        avatar.textContent = getInitial(friend.username);
    }

    if (name) {
        name.textContent =
            friend.username || "Unknown user";
    }

    if (status) {
        const online = friend.onl === true;

        status.textContent = online
            ? "● Online"
            : "● Offline";

        status.classList.toggle("online", online);
        status.classList.toggle("offline", !online);
    }
}


/* =========================================================
   MESSAGING - LOAD MESSAGES
   ========================================================= */

async function loadMessages() {
    if (!selectedFriend || !currentUser) {
        return;
    }

    const userId = currentUser.id;
    const friendId = selectedFriend.id;

    const requestVersion = ++messageLoadVersion;

    try {
        const result = await supabaseClient
            .from("direct_messages")
            .select(
                "id,sender_id,recipient_id,content,created_at"
            )
            .or(
                `and(sender_id.eq.${userId},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${userId})`
            )
            .order("created_at", {
                ascending: true
            });

        if (result.error) {
            throw result.error;
        }

        if (
            requestVersion !== messageLoadVersion ||
            currentUser?.id !== userId ||
            selectedFriend?.id !== friendId
        ) {
            return;
        }

        renderMessages(result.data || []);

    } catch (error) {
        console.error("Message loading failed:", error);

        showNotice(
            "Unable to load messages: " + error.message,
            true
        );
    }
}


/* =========================================================
   MESSAGING - RENDER MESSAGES
   ========================================================= */

function renderMessages(messages) {
    const list = $("messagesList");

    if (!list) return;

    list.replaceChildren();

    const emptyChat = $("emptyChat");

    if (emptyChat) {
        emptyChat.hidden = true;
    }

    list.hidden = false;

    if (!messages.length) {
        const empty = document.createElement("div");

        empty.className = "empty-chat";

        const title = document.createElement("strong");

        title.textContent = "Start the conversation.";

        const description = document.createElement("p");

        description.textContent =
            "Send a message to get things going.";

        empty.append(title, description);

        list.appendChild(empty);

    } else {
        const todayKey = getDateKey(new Date());

        let previousDate = null;

        for (const message of messages) {
            const messageDate =
                new Date(message.created_at);

            if (
                Number.isNaN(messageDate.getTime())
            ) {
                continue;
            }

            const dateKey = getDateKey(messageDate);

            if (dateKey !== previousDate) {
                const separator =
                    document.createElement("div");

                separator.className =
                    "message-date-separator";

                const dateLabel =
                    document.createElement("span");

                dateLabel.textContent =
                    dateKey === todayKey
                        ? "Today"
                        : messageDate.toLocaleDateString([], {
                            month: "long",
                            day: "numeric",
                            year: "numeric"
                        });

                separator.appendChild(dateLabel);

                list.appendChild(separator);

                previousDate = dateKey;
            }

            const sent =
                message.sender_id === currentUser?.id;

            const row =
                document.createElement("div");

            row.className =
                "message-row " +
                (sent ? "sent" : "received");

            const bubble =
                document.createElement("div");

            bubble.className = "message-bubble";
            bubble.textContent = message.content || "";

            const time =
                document.createElement("span");

            time.className = "message-time";
            time.textContent =
                formatTime(message.created_at);

            if (sent) {
                row.append(time, bubble);
            } else {
                row.append(bubble, time);
            }

            list.appendChild(row);
        }
    }

    requestAnimationFrame(() => {
        const scroller = $("messagesScroll");

        if (scroller) {
            scroller.scrollTop =
                scroller.scrollHeight;
        }
    });
}


/* =========================================================
   MESSAGING - SEND MESSAGE
   ========================================================= */

async function sendMessage(event) {
    if (event) {
        event.preventDefault();
    }

    if (!currentUser || !selectedFriend) {
        return;
    }

    const input = $("messageInput");

    if (!input) return;

    const messageText = input.value.trim();

    if (!messageText) return;

    const senderId = currentUser.id;
    const recipientId = selectedFriend.id;

    const originalText = messageText;

    setComposerEnabled(false);

    try {
        const result = await supabaseClient
            .from("direct_messages")
            .insert({
                sender_id: senderId,
                recipient_id: recipientId,
                content: originalText
            });

        if (result.error) {
            throw result.error;
        }

        // Do not clear another conversation's input.
        if (
            currentUser?.id === senderId &&
            selectedFriend?.id === recipientId
        ) {
            input.value = "";
        }

        const friend = friends.find(
            item => item.id === recipientId
        );

        if (friend) {
            friend.recentMessage = originalText;
            friend.lastActivity = Date.now();

            friends.sort(
                (a, b) => b.lastActivity - a.lastActivity
            );

            renderConversationList();
        }

        if (selectedFriend?.id === recipientId) {
            await loadMessages();
        }

    } catch (error) {
        console.error("Message send failed:", error);

        showNotice(
            "Message could not be sent: " + error.message,
            true
        );

    } finally {
        if (
            selectedFriend &&
            currentUser?.id === senderId
        ) {
            setComposerEnabled(true);

            if (selectedFriend.id === recipientId) {
                input.focus();
            }
        } else {
            setComposerEnabled(false);
        }
    }
}


/* =========================================================
   MESSAGING - REALTIME
   ========================================================= */

function subscribeToMessages() {
    if (realtimeChannel) {
        supabaseClient.removeChannel(realtimeChannel);
        realtimeChannel = null;
    }

    if (!selectedFriend || !currentUser) {
        return;
    }

    const userId = currentUser.id;
    const friendId = selectedFriend.id;

    realtimeChannel = supabaseClient
        .channel(
            "direct-messages-" +
            userId + "-" + friendId
        )

        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "direct_messages",
                filter: `recipient_id=eq.${userId}`
            },
            payload => {
                handleRealtimeMessage(
                    payload.new,
                    friendId
                );
            }
        )

        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "direct_messages",
                filter: `sender_id=eq.${userId}`
            },
            payload => {
                handleRealtimeMessage(
                    payload.new,
                    friendId
                );
            }
        )

        .subscribe(status => {
            if (
                status === "CHANNEL_ERROR" ||
                status === "TIMED_OUT"
            ) {
                console.warn(
                    "Realtime status:",
                    status
                );
            }
        });
}


function handleRealtimeMessage(message, friendId) {
    if (!currentUser || !message) return;

    const belongsToConversation =
        (
            message.sender_id === currentUser.id &&
            message.recipient_id === friendId
        ) ||
        (
            message.sender_id === friendId &&
            message.recipient_id === currentUser.id
        );

    if (!belongsToConversation) {
        return;
    }

    if (selectedFriend?.id === friendId) {
        loadMessages();
    }

    updateConversationPreview(friendId, message);
}


function updateConversationPreview(friendId, message) {
    const friend = friends.find(
        item => item.id === friendId
    );

    if (!friend) return;

    friend.recentMessage = message.content || "";

    friend.lastActivity = message.created_at
        ? new Date(message.created_at).getTime()
        : Date.now();

    friends.sort(
        (a, b) => b.lastActivity - a.lastActivity
    );

    renderConversationList();
}


/* =========================================================
   OLD TEXT-ONLY POSTS
   Uses the original "posts" table.
   Separate from the image-capable "feed" table.
   ========================================================= */

function renderFeedMessage(message) {
    const contentArea = $("content");

    if (!contentArea) return;

    contentArea.replaceChildren();

    const empty = document.createElement("div");

    empty.className = "feed-empty";
    empty.textContent = message;

    contentArea.appendChild(empty);
}


/* =========================================================
   OLD POSTS - LOAD POSTS
   ========================================================= */

async function loadPosts() {
    if (postsLoading) {
        refreshRequested = true;
        return;
    }

    const contentArea = $("content");

    if (!contentArea) {
        console.error(
            "Posts content element not found."
        );
        return;
    }

    postsLoading = true;

    try {
        const { data: posts, error } =
            await supabaseClient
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
                .order("created_at", {
                    ascending: true
                });

        if (error) {
            throw error;
        }

        const isAdmin =
            currentProfile?.is_platformadmin === true;

        contentArea.replaceChildren();

        if (!posts || posts.length === 0) {
            renderFeedMessage(
                "No posts yet. Be the first to share something!"
            );

            return;
        }

        posts.forEach(post => {
            const article =
                document.createElement("article");

            article.className = "post";
            article.id = `post-${post.id}`;

            const avatar =
                document.createElement("div");

            avatar.className = "post_avatar";

            const avatarImage =
                document.createElement("img");

            avatarImage.src = "CDN/User64.png";
            avatarImage.alt = "User avatar";
            avatarImage.width = 24;
            avatarImage.height = 24;

            avatar.appendChild(avatarImage);

            const body =
                document.createElement("div");

            body.className = "post_body";

            const header =
                document.createElement("div");

            header.className = "post_header";

            const username =
                document.createElement("span");

            username.className = "post_user";

            username.textContent =
                post.profiles?.username || "Anonymous";

            const date =
                document.createElement("span");

            date.className = "post_date";

            date.textContent =
                formatPostDate(post.created_at);

            header.append(username, date);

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

            const postContent =
                document.createElement("div");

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


/* =========================================================
   OLD POSTS - COMPOSER INPUT
   IMPORTANT:
   Home uses homePostInput.
   Messaging uses messageInput.
   These IDs must stay separate.
   ========================================================= */

function getFeedInput() {
    const dedicatedInput =
        $("feedMessageInput") ||
        $("homePostInput") ||
        $("postInput");

    if (dedicatedInput) {
        return dedicatedInput;
    }

    const button =
        document.querySelector(".message_button");

    if (button) {
        const container = button.parentElement;

        const input = container?.querySelector(
            "textarea, input"
        );

        if (input) {
            return input;
        }
    }

    return null;
}


/* =========================================================
   OLD POSTS - CREATE POSTS
   ========================================================= */

async function sendPost() {
    const input = getFeedInput();

    const button =
        document.querySelector(".message_button");

    if (!input) {
        console.error(
            "Posts composer input not found. Check homePostInput."
        );
        return;
    }

    const text = input.value.trim();

    if (!text) return;

    if (!currentUser) {
        showNotice(
            "You must be signed in to create a post.",
            true
        );
        return;
    }

    if (button) {
        button.disabled = true;
        button.textContent = "Posting...";
    }

    try {
        const { error } = await supabaseClient
            .from("posts")
            .insert({
                user_id: currentUser.id,
                title: text,
                content: text
            });

        if (error) {
            throw error;
        }

        input.value = "";

        await loadPosts();

        const contentArea = $("content");

        if (contentArea) {
            requestAnimationFrame(() => {
                contentArea.scrollTop =
                    contentArea.scrollHeight;
            });
        }

    } catch (error) {
        console.error("Post creation failed:", error);

        showNotice(
            "Unable to create post: " + error.message,
            true
        );

    } finally {
        if (button) {
            button.disabled = false;
            button.textContent = "Post";
        }
    }
}


/* =========================================================
   OLD POSTS - DELETE POSTS
   ========================================================= */

async function deletePost(postId) {
    if (!currentUser) {
        showNotice(
            "You must be signed in.",
            true
        );
        return;
    }

    if (!currentProfile?.is_platformadmin) {
        showNotice(
            "You do not have permission to delete posts.",
            true
        );
        return;
    }

    if (
        !confirm(
            "Are you sure you want to delete this post?"
        )
    ) {
        return;
    }

    try {
        const { error } = await supabaseClient
            .from("posts")
            .delete()
            .eq("id", postId);

        if (error) {
            throw error;
        }

        const article = $(`post-${postId}`);

        if (article) {
            article.remove();
        }

        const contentArea = $("content");

        if (
            contentArea &&
            !contentArea.querySelector(".post")
        ) {
            renderFeedMessage("No posts yet.");
        }

    } catch (error) {
        console.error("Post deletion failed:", error);

        showNotice(
            "Unable to delete post: " + error.message,
            true
        );
    }
}


/* =========================================================
   OLD POSTS - AUTOMATIC REFRESH
   ========================================================= */

function startFeedRefresh() {
    if (postsRefreshTimer) {
        clearInterval(postsRefreshTimer);
    }

    postsRefreshTimer = setInterval(() => {
        if (currentUser) {
            loadPosts();
        }
    }, 10000);
}


/* =========================================================
   LOGOUT
   ========================================================= */

async function logout() {
    try {
        const { error } =
            await supabaseClient.auth.signOut();

        if (error) {
            throw error;
        }

        window.location.href = "./Auth/";

    } catch (error) {
        console.error("Logout failed:", error);

        showNotice(
            "Logout failed: " + error.message,
            true
        );
    }
}


/* =========================================================
   RESET APPLICATION STATE
   ========================================================= */

function resetApplicationState() {
    currentUser = null;
    currentProfile = null;

    feedUser = null;
    feedProfile = null;

    selectedFriend = null;
    friends = [];

    messageLoadVersion++;
    authLoadVersion++;

    if (realtimeChannel) {
        supabaseClient.removeChannel(realtimeChannel);
        realtimeChannel = null;
    }

    if (postsRefreshTimer) {
        clearInterval(postsRefreshTimer);
        postsRefreshTimer = null;
    }

    const messagesList = $("messagesList");

    if (messagesList) {
        messagesList.replaceChildren();
        messagesList.hidden = true;
    }

    if ($("emptyChat")) {
        $("emptyChat").hidden = false;
    }

    if ($("headerName")) {
        $("headerName").textContent =
            "Select a conversation";
    }

    if ($("headerAvatar")) {
        $("headerAvatar").textContent = "?";
    }

    if ($("headerStatus")) {
        $("headerStatus").textContent = "";
    }

    if ($("conversationCount")) {
        $("conversationCount").textContent =
            "Not signed in";
    }

    if ($("conversationList")) {
        $("conversationList").innerHTML =
            '<div class="no-conversations">Please sign in to continue.</div>';
    }

    if ($("messageInput")) {
        $("messageInput").value = "";
    }

    setComposerEnabled(false);

    updateAuthenticationUI();
    updateTopbarUser(null);
}


/* =========================================================
   AUTHENTICATION SESSION HANDLER
   ========================================================= */

async function handleAuthSession(session) {
    const requestVersion = ++authLoadVersion;

    if (!session?.user) {
        resetApplicationState();
        return;
    }

    const user = session.user;

    currentUser = user;

    try {
        const profile = await getProfile(user.id);

        if (
            requestVersion !== authLoadVersion ||
            currentUser?.id !== user.id
        ) {
            return;
        }

        currentProfile = profile;

        feedUser = currentUser;
        feedProfile = currentProfile;

        await updateAuthenticationUI();

        if (
            requestVersion !== authLoadVersion ||
            currentUser?.id !== user.id
        ) {
            return;
        }

        await Promise.all([
            loadFriends(),
            loadPosts()
        ]);

        startFeedRefresh();

        console.log(
            "Polaris Social initialized:",
            currentProfile?.username || user.email
        );

    } catch (error) {
        console.error(
            "Authentication initialization failed:",
            error
        );

        showNotice(
            "Unable to initialize account: " +
            error.message,
            true
        );
    }
}


/* =========================================================
   AUTHENTICATION STATE LISTENER
   ========================================================= */

supabaseClient.auth.onAuthStateChange(
    (event, session) => {
        if (
            event === "SIGNED_IN" ||
            event === "INITIAL_SESSION" ||
            event === "TOKEN_REFRESHED" ||
            event === "USER_UPDATED"
        ) {
            // Defer async Supabase calls outside the auth callback.
            setTimeout(() => {
                handleAuthSession(session);
            }, 0);
        }

        if (event === "SIGNED_OUT") {
            resetApplicationState();
        }
    }
);


/* =========================================================
   EVENT LISTENERS
   ========================================================= */

function setupEventListeners() {
    // Messaging search.
    const searchInput = $("searchInput");

    if (
        searchInput &&
        searchInput.dataset.bound !== "true"
    ) {
        searchInput.dataset.bound = "true";

        searchInput.addEventListener(
            "input",
            renderConversationList
        );
    }

    // Messaging form.
    const messageForm = $("messageForm");

    if (
        messageForm &&
        messageForm.dataset.bound !== "true"
    ) {
        messageForm.dataset.bound = "true";

        messageForm.addEventListener(
            "submit",
            sendMessage
        );
    }

    // Messaging Enter key.
    const messageInput = $("messageInput");

    if (
        messageInput &&
        messageInput.dataset.bound !== "true"
    ) {
        messageInput.dataset.bound = "true";

        messageInput.addEventListener(
            "keydown",
            event => {
                if (
                    event.key === "Enter" &&
                    !event.shiftKey
                ) {
                    event.preventDefault();

                    if (messageForm) {
                        messageForm.requestSubmit();
                    }
                }
            }
        );
    }

    // Original text-only posts button.
    const postButton =
        document.querySelector(".message_button");

    if (
        postButton &&
        postButton.dataset.bound !== "true"
    ) {
        postButton.dataset.bound = "true";

        postButton.addEventListener(
            "click",
            event => {
                event.preventDefault();
                sendPost();
            }
        );
    }

    // Original text-only posts Enter key.
    const feedInput = getFeedInput();

    if (
        feedInput &&
        feedInput.dataset.bound !== "true"
    ) {
        feedInput.dataset.bound = "true";

        feedInput.addEventListener(
            "keydown",
            event => {
                if (
                    event.key === "Enter" &&
                    !event.shiftKey
                ) {
                    event.preventDefault();
                    sendPost();
                }
            }
        );
    }

    // New image-capable feed refresh button.
    const feedRefresh = $("feedRefresh");

    if (
        feedRefresh &&
        feedRefresh.dataset.bound !== "true"
    ) {
        feedRefresh.dataset.bound = "true";

        feedRefresh.addEventListener("click", () => {
            document.dispatchEvent(
                new CustomEvent("polaris:feed-refresh")
            );
        });
    }

    // Logout buttons.
    $$(
        "#logoutButton, #logout, [data-action='logout']"
    ).forEach(button => {
        if (button.dataset.logoutBound === "true") {
            return;
        }

        button.dataset.logoutBound = "true";

        button.addEventListener(
            "click",
            event => {
                event.preventDefault();
                logout();
            }
        );
    });
}


/* =========================================================
   APPLICATION INITIALIZATION
   ========================================================= */

async function initialize() {
    if (initialized) return;

    initialized = true;

    try {
        if (!window.supabase) {
            throw new Error(
                "Supabase JS failed to load."
            );
        }

        initializePageNavigation();
        initializeMessagingLayout();
        setupEventListeners();

        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        const session = data.session;

        if (!session?.user) {
            currentUser = null;
            currentProfile = null;

            await updateAuthenticationUI();

            setComposerEnabled(false);

            if ($("conversationCount")) {
                $("conversationCount").textContent =
                    "Not signed in";
            }

            if ($("conversationList")) {
                $("conversationList").innerHTML =
                    '<div class="no-conversations">Please sign in to view your conversations.</div>';
            }

            return;
        }

        await handleAuthSession(session);

    } catch (error) {
        console.error(
            "Initialization failed:",
            error
        );

        if ($("conversationCount")) {
            $("conversationCount").textContent =
                "Unable to load";
        }

        if ($("conversationList")) {
            $("conversationList").innerHTML =
                '<div class="no-conversations">Could not load conversations.</div>';
        }

        showNotice(
            "Polaris Social initialization failed: " +
            error.message,
            true
        );
    }
}


/* =========================================================
   GLOBAL FUNCTIONS
   Supports existing HTML onclick handlers.
   ========================================================= */

window.navigateTo = navigateTo;
window.updateTopbar = updateTopbar;
window.logout = logout;

window.sendMessage = sendMessage;
window.sendPost = sendPost;

window.loadPosts = loadPosts;
window.loadFriends = loadFriends;
window.loadMessages = loadMessages;

window.openConversation = openConversation;
window.deletePost = deletePost;


/* =========================================================
   START APPLICATION
   ========================================================= */

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initialize,
        { once: true }
    );
} else {
    initialize();
}