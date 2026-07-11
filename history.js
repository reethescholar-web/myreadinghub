/**
 * history.js — renders the small "recently opened" list on the Home tab.
 * Recording happens via Storage.recordOpened(); this file just displays it.
 */
const History = (function () {
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function timeAgo(timestamp) {
    const seconds = Math.floor((Date.now() - timestamp) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return minutes + "m ago";
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return hours + "h ago";
    const days = Math.floor(hours / 24);
    return days + "d ago";
  }

  function renderRecentHistory(containerId, onOpen) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const history = Storage.getHistory();
    if (!history.recentlyOpened.length) {
      container.innerHTML = "";
      return;
    }
    const items = history.recentlyOpened.map(function (item) {
      return '<button type="button" class="history-item" data-id="' + escapeHtml(item.id) + '">' +
        '<span class="history-title">' + escapeHtml(item.title || "Untitled") + "</span>" +
        '<span class="history-time">' + timeAgo(item.timestamp) + "</span>" +
        "</button>";
    }).join("");
    container.innerHTML = '<div class="section-title">Recently opened</div><div class="history-list">' + items + "</div>";
    container.querySelectorAll(".history-item").forEach(function (btn) {
      btn.addEventListener("click", function () { onOpen(btn.dataset.id); });
    });
  }

  return { renderRecentHistory: renderRecentHistory };
})();
