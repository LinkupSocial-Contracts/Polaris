
        "use strict";

        const SUPABASE_URL = "https://paotmlgoayixvwozvohp.supabase.co";
        const SUPABASE_ANON_KEY = "sb_publishable_XX-Ofl8fQ1JL7n6Ei6kFdw_sb5bT-xk";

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

        const $ = id => document.getElementById(id);

        let currentUser = null;
        let selectedFriend = null;
        let friends = [];
        let realtimeChannel = null;
        let noticeTimer = null;
        let messageLoadVersion = 0;

        function showNotice(message, isError = false) {
            const notice = $("notice");
            notice.textContent = message;
            notice.classList.toggle("error", isError);
            notice.hidden = false;

            clearTimeout(noticeTimer);
            noticeTimer = setTimeout(() => {
                notice.hidden = true;
            }, 6000);
        }

        function getInitial(username) {
            return (username || "?").trim().charAt(0).toUpperCase() || "?";
        }

        function formatTime(value) {
            if (!value) return "";

            const date = new Date(value);
            if (Number.isNaN(date.getTime())) return "";

            return date.toLocaleTimeString([], {
                hour: "numeric",
                minute: "2-digit"
            });
        }

        function setHeader(friend) {
            $("headerAvatar").textContent = getInitial(friend.username);
            $("headerName").textContent = friend.username || "Unknown user";

            const online = friend.onl === true;

            $("headerStatus").textContent = online ? "● Online" : "● Offline";
            $("headerStatus").classList.toggle("online", online);
        }

        function setComposerEnabled(enabled) {
            $("messageInput").disabled = !enabled;
            $("sendButton").disabled = !enabled;

            $("messageInput").placeholder = enabled
                ? "Write a message..."
                : "Select a conversation first...";
        }

        function renderConversationList() {
            const list = $("conversationList");
            const query = $("searchInput").value.trim().toLowerCase();

            list.replaceChildren();

            const filtered = friends.filter(friend =>
                (friend.username || "").toLowerCase().includes(query)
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

                if (friend.onl === true) {
                    status.classList.add("online");
                }

                avatar.appendChild(status);

                const details = document.createElement("div");
                details.className = "conversation-details";

                const name = document.createElement("div");
                name.className = "conversation-name";
                name.textContent = friend.username || "Unknown user";

                const preview = document.createElement("div");
                preview.className = "conversation-preview";
                preview.textContent = friend.recentMessage || "No messages yet";

                details.append(name, preview);
                button.append(avatar, details);

                button.addEventListener("click", () => openConversation(friend));

                list.appendChild(button);
            }

            $("conversationCount").textContent =
                `${friends.length} Conversation${friends.length === 1 ? "" : "s"}`;
        }

        // Get latest messages from direct_messages.content
        async function getLatestMessages(friendIds) {
            const columns = "id,sender_id,recipient_id,content,created_at";

            const [sentResult, receivedResult] = await Promise.all([
                supabaseClient
                    .from("direct_messages")
                    .select(columns)
                    .eq("sender_id", currentUser.id)
                    .order("created_at", { ascending: false }),

                supabaseClient
                    .from("direct_messages")
                    .select(columns)
                    .eq("recipient_id", currentUser.id)
                    .order("created_at", { ascending: false })
            ]);

            if (sentResult.error) throw sentResult.error;
            if (receivedResult.error) throw receivedResult.error;

            const latestByFriend = new Map();

            const allMessages = [
                ...(sentResult.data || []),
                ...(receivedResult.data || [])
            ];

            for (const message of allMessages) {
                const friendId = message.sender_id === currentUser.id
                    ? message.recipient_id
                    : message.sender_id;

                if (!friendIds.has(friendId)) continue;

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

        // Load friends using profiles.friends
        async function loadFriends() {
            $("conversationList").innerHTML =
                '<div class="loading">Loading conversations...</div>';

            const profileResult = await supabaseClient
                .from("profiles")
                .select("id,username,friends")
                .eq("id", currentUser.id)
                .maybeSingle();

            if (profileResult.error) throw profileResult.error;

            const profile = profileResult.data;

            const friendUsernames = Array.isArray(profile?.friends)
                ? [...new Set(
                    profile.friends.filter(
                        value => typeof value === "string" && value.trim()
                    )
                )]
                : [];

            if (!friendUsernames.length) {
                friends = [];
                selectedFriend = null;
                renderConversationList();
                return;
            }

            const friendResult = await supabaseClient
                .from("profiles")
                .select("id,username,onl")
                .in("username", friendUsernames);

            if (friendResult.error) throw friendResult.error;

            const profiles = friendResult.data || [];

            const friendIds = new Set(profiles.map(friend => friend.id));

            const latestMessages = await getLatestMessages(friendIds);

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

            friends.sort((a, b) => b.lastActivity - a.lastActivity);

            renderConversationList();
        }

        // Open conversation
        async function openConversation(friend) {
            selectedFriend = friend;

            setHeader(friend);
            setComposerEnabled(true);
            renderConversationList();

            await loadMessages();

            subscribeToMessages();

            $("messageInput").focus();
        }

        // Load conversation messages
        async function loadMessages() {
            if (!selectedFriend || !currentUser) return;

            const friendId = selectedFriend.id;
            const requestVersion = ++messageLoadVersion;

            try {
                const result = await supabaseClient
                    .from("direct_messages")
                    .select("id,sender_id,recipient_id,content,created_at")
                    .or(
                        `and(sender_id.eq.${currentUser.id},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${currentUser.id})`
                    )
                    .order("created_at", { ascending: true });

                if (result.error) throw result.error;

                if (
                    requestVersion !== messageLoadVersion ||
                    selectedFriend?.id !== friendId
                ) return;

                renderMessages(result.data || []);

            } catch (error) {
                console.error("Message loading failed:", error);
                showNotice("Unable to load messages: " + error.message, true);
            }
        }

        // Render messages
        
function renderMessages(messages) {
    const list = $("messagesList");

    list.replaceChildren();

    $("emptyChat").hidden = true;
    list.hidden = false;

    if (!messages.length) {
        const empty = document.createElement("div");
        empty.className = "empty-chat";

        const title = document.createElement("strong");
        title.textContent = "Start the conversation.";

        const description = document.createElement("p");
        description.textContent = "Send a message to get things going.";

        empty.append(title, description);
        list.appendChild(empty);
    }

    // Get today's date
    const today = new Date();

    const todayKey = [
        today.getFullYear(),
        today.getMonth(),
        today.getDate()
    ].join("-");

    let previousDate = null;

    for (const message of messages) {
        const messageDate = new Date(message.created_at);

        if (Number.isNaN(messageDate.getTime())) continue;

        const dateKey = [
            messageDate.getFullYear(),
            messageDate.getMonth(),
            messageDate.getDate()
        ].join("-");

        // Add date separator when the date changes
        if (dateKey !== previousDate) {
            const separator = document.createElement("div");
            separator.className = "message-date-separator";

            const dateLabel = document.createElement("span");

            if (dateKey === todayKey) {
                dateLabel.textContent = "Today";
            } else {
                dateLabel.textContent = messageDate.toLocaleDateString([], {
                    month: "long",
                    day: "numeric",
                    year: "numeric"
                });
            }

            separator.appendChild(dateLabel);
            list.appendChild(separator);

            previousDate = dateKey;
        }

        const sent = message.sender_id === currentUser.id;

        const row = document.createElement("div");
        row.className = "message-row " +
            (sent ? "sent" : "received");

        const bubble = document.createElement("div");
        bubble.className = "message-bubble";
        bubble.textContent = message.content || "Error";

        const time = document.createElement("span");
        time.className = "message-time";
        time.textContent = formatTime(message.created_at);

        if (sent) {
            row.append(time, bubble);
        } else {
            row.append(bubble, time);
        }

        list.appendChild(row);
    }

    requestAnimationFrame(() => {
        const scroller = $("messagesScroll");
        scroller.scrollTop = scroller.scrollHeight;
    });
}


        // Send message to direct_messages table
        async function sendMessage(event) {
            event.preventDefault();

            if (!currentUser || !selectedFriend) return;

            const input = $("messageInput");
            const messageText = input.value.trim();

            if (!messageText) return;

            const recipientId = selectedFriend.id;

            setComposerEnabled(false);

            try {
                const result = await supabaseClient
                    .from("direct_messages")
                    .insert({
                        sender_id: currentUser.id,
                        recipient_id: recipientId,
                        content: messageText,
                        created_at: new Date().toISOString()
                    });

                if (result.error) throw result.error;

                input.value = "";

                const friend = friends.find(item => item.id === recipientId);

                if (friend) {
                    friend.recentMessage = messageText;
                    friend.lastActivity = Date.now();

                    friends.sort((a, b) => b.lastActivity - a.lastActivity);

                    renderConversationList();
                }

                await loadMessages();

            } catch (error) {
                console.error("Message send failed:", error);
                showNotice("Message could not be sent: " + error.message, true);

            } finally {
                setComposerEnabled(!!selectedFriend);

                if (selectedFriend) input.focus();
            }
        }

        // Realtime subscriptions
        function subscribeToMessages() {
            if (realtimeChannel) {
                supabaseClient.removeChannel(realtimeChannel);
                realtimeChannel = null;
            }

            if (!selectedFriend) return;

            const friendId = selectedFriend.id;

            realtimeChannel = supabaseClient
                .channel("direct-messages-" + currentUser.id + "-" + friendId)

                .on(
                    "postgres_changes",
                    {
                        event: "INSERT",
                        schema: "public",
                        table: "direct_messages",
                        filter: `recipient_id=eq.${currentUser.id}`
                    },
                    payload => handleRealtimeMessage(payload.new, friendId)
                )

                .on(
                    "postgres_changes",
                    {
                        event: "INSERT",
                        schema: "public",
                        table: "direct_messages",
                        filter: `sender_id=eq.${currentUser.id}`
                    },
                    payload => handleRealtimeMessage(payload.new, friendId)
                )

                .subscribe(status => {
                    if (
                        status === "CHANNEL_ERROR" ||
                        status === "TIMED_OUT"
                    ) {
                        console.warn("Realtime status:", status);
                    }
                });
        }

        function handleRealtimeMessage(message, friendId) {
            const belongsToConversation =
                (
                    message.sender_id === currentUser.id &&
                    message.recipient_id === friendId
                ) ||
                (
                    message.sender_id === friendId &&
                    message.recipient_id === currentUser.id
                );

            if (!belongsToConversation) return;

            if (selectedFriend?.id === friendId) {
                loadMessages();
            }

            updateConversationPreview(friendId, message);
        }

        function updateConversationPreview(friendId, message) {
            const friend = friends.find(item => item.id === friendId);

            if (!friend) return;

            friend.recentMessage = message.content || "";

            friend.lastActivity = message.created_at
                ? new Date(message.created_at).getTime()
                : Date.now();

            friends.sort((a, b) => b.lastActivity - a.lastActivity);

            renderConversationList();
        }

        // Initialize
        async function initialize() {
            try {
                if (!window.supabase) {
                    throw new Error("Supabase JS failed to load.");
                }

                const { data, error } = await supabaseClient.auth.getSession();

                if (error) throw error;

                currentUser = data.session?.user || null;

                if (!currentUser) {
                    $("conversationCount").textContent = "Not signed in";

                    $("conversationList").innerHTML =
                        '<div class="no-conversations">' +
                        'Please sign in to view your conversations.' +
                        '</div>';

                    setComposerEnabled(false);
                    return;
                }

                await loadFriends();

            } catch (error) {
                console.error("Initialization failed:", error);

                $("conversationCount").textContent = "Unable to load";

                $("conversationList").innerHTML =
                    '<div class="no-conversations">' +
                    'Could not load conversations.' +
                    '</div>';

                showNotice("Messaging error: " + error.message, true);
            }
        }

        // Event listeners
        $("searchInput").addEventListener("input", renderConversationList);

        $("messageForm").addEventListener("submit", sendMessage);

        $("messageInput").addEventListener("keydown", event => {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                $("messageForm").requestSubmit();
            }
        });

        // Authentication changes
        supabaseClient.auth.onAuthStateChange((event, session) => {
            if (event === "SIGNED_OUT") {
                currentUser = null;
                selectedFriend = null;
                friends = [];
                messageLoadVersion++;

                if (realtimeChannel) {
                    supabaseClient.removeChannel(realtimeChannel);
                    realtimeChannel = null;
                }

                renderConversationList();
                setComposerEnabled(false);

                $("emptyChat").hidden = false;
                $("messagesList").hidden = true;

                $("headerName").textContent = "Signed out";
                $("headerStatus").textContent = "";
                $("conversationCount").textContent = "0 Conversations";

            } else if (event === "SIGNED_IN" && session?.user) {
                currentUser = session.user;

                loadFriends().catch(error => {
                    console.error(error);
                    showNotice("Unable to load conversations: " + error.message, true);
                });
            }
        });

        initialize();
        

        function navigateTo(pageId, button) {
            const target = document.getElementById(pageId);

            if (!target || !target.classList.contains("app-page")) {
                console.error("Page not found:", pageId);
                return;
            }

            // Hide all pages
            document.querySelectorAll(".app-page").forEach(page => {
                page.style.display = "none";
                page.classList.remove("page-animate");
            });

            // Show selected page
            target.style.display = "block";

            // Restart animation
            void target.offsetWidth;

            target.classList.add("page-animate");

            // Update sidebar selection
            document.querySelectorAll(".sidebar-button").forEach(btn => {
                btn.classList.remove("active");
            });

            if (button) {
                button.classList.add("active");
            }
        }

        
        async function logout() {
            try {
                const { error } = await supabaseClient.auth.signOut();

                if (error) throw error;

                // Remove active Realtime subscription
                if (realtimeChannel) {
                    await supabaseClient.removeChannel(realtimeChannel);
                    realtimeChannel = null;
                }

                // Reset messaging state
                currentUser = null;
                selectedFriend = null;
                friends = [];

                // Clear message interface
                $("messagesList").replaceChildren();
                $("messagesList").hidden = true;
                $("emptyChat").hidden = false;

                $("headerName").textContent = "Signed out";
                $("headerAvatar").textContent = "?";
                $("headerStatus").textContent = "";

                $("conversationCount").textContent = "Not signed in";

                $("conversationList").innerHTML =
                    '<div class="no-conversations">Please sign in to continue.</div>';

                $("messageInput").value = "";
                setComposerEnabled(false);

                showNotice("Successfully logged out.");

                window.location.href = './Auth/'

            } catch (error) {
                console.error("Logout failed:", error);
                showNotice("Logout failed: " + error.message, true);
            }
        }
