function openNotifications() {
    const panel = document.getElementById("notification-banner");

    panel.style.display = "block";
    panel.classList.remove("notification-closing");
}

function closeNotifications() {
    const panel = document.getElementById("notification-banner");

    panel.style.display = "none";
}