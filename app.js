/**
 * app.js — main controller. This is a normal website: it assumes you're
 * online, same as any other site you'd use on your phone. No offline
 * write queue, no service worker, no in-app browser, no share intent
 * handling — just the library.
 */
(function () {
  const state = {
    data: [],
    tags: [],
    filter: "all",
    favOnly: false,
    rating: 0,
    favorite: false,
    selectedTags: [],
    currentId: null,
    edit: false,
    entryStatus: "Queued"
  };
  const statuses = ["All", "Queued", "Reading", "Completed", "Dropped", "Favorites"];
  const entryStatuses = ["Queued", "Reading", "Completed", "Dropped"];

  function byId(id) { return document.getElementById(id); }
  function text(value) { return value == null ? "" : String(value); }
  function isFav(book) { return String(book.Favorite).toLowerCase() === "true"; }
  function tagsOf(book) { return text(book.Tags).split(",").map(function (t) { return t.trim(); }).filter(Boolean); }
  function esc(value) {
    return text(value).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function showLoader(label) { byId("loaderText").textContent = label; byId("loader").classList.add("active"); }
  function hideLoader() { byId("loader").classList.remove("active"); }
  function toast(message) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2200);
  }

  // ── Data loading ─────────────────────────────────────────────────────
  function load() {
    showLoader("Loading library...");
    API.getEntries()
      .then(function (rows) {
        hideLoader();
        state.data = rows || [];
        renderAll();
      })
      .catch(function (err) {
        hideLoader();
        toast(err.message || "Could not load your library. Check your connection.");
      });

    API.getTags()
      .then(function (tags) { state.tags = tags || []; })
      .catch(function () { /* tag suggestions just stay empty, non-critical */ });
  }

  function renderAll() {
    renderStats();
    renderHome();
    renderLibrary();
    renderTagSuggestions();
    renderTagsPage();
    History.renderRecentHistory("recentHistory", function (id) { openBook(id); });
  }

  function showTab(tab) {
    document.querySelectorAll(".tab").forEach(function (b) { b.classList.toggle("active", b.dataset.tab === tab); });
    document.querySelectorAll(".view").forEach(function (v) { v.classList.toggle("active", v.id === tab); });
  }

  function renderStats() {
    byId("totalCount").textContent = state.data.length;
    byId("readingCount").textContent = state.data.filter(function (b) { return b.Status === "Reading"; }).length;
    byId("favoriteCount").textContent = state.data.filter(isFav).length;
  }

  // ── Filters ──────────────────────────────────────────────────────────
  function renderFilterButtons() {
    byId("filters").innerHTML = "";
    statuses.forEach(function (status) {
      const btn = document.createElement("button");
      btn.className = "chip";
      btn.textContent = status;
      btn.addEventListener("click", function () {
        state.filter = status === "Favorites" ? "all" : status.toLowerCase();
        state.favOnly = status === "Favorites";
        renderFilterButtons();
        renderLibrary();
      });
      btn.classList.toggle("active", (status === "Favorites" && state.favOnly) || status.toLowerCase() === state.filter);
      byId("filters").appendChild(btn);
    });
  }

  function filteredData() {
    const q = byId("search") ? byId("search").value.toLowerCase().trim() : "";
    let list = state.data.slice();
    if (state.favOnly) list = list.filter(isFav);
    if (state.filter !== "all") list = list.filter(function (b) { return text(b.Status).toLowerCase() === state.filter; });
    if (q) list = list.filter(function (b) {
      return [b.Title, b.Author, b.Type, b.Genre, b.Couple, b.Tags, b.Link, b.Notes].join(" ").toLowerCase().indexOf(q) > -1;
    });
    const sort = byId("sortBy") ? byId("sortBy").value : "title";
    list.sort(function (a, b) {
      if (sort === "rating") return Number(b.Rating || 0) - Number(a.Rating || 0);
      if (sort === "reread") return Number(b.Rereadability || 0) - Number(a.Rereadability || 0);
      if (sort === "recent") return text(b.DateAdded).localeCompare(text(a.DateAdded));
      return text(a.Title).localeCompare(text(b.Title));
    });
    return list;
  }

  function renderLibrary() {
    const list = filteredData();
    const box = byId("libraryList");
    box.innerHTML = "";
    if (!list.length) { box.innerHTML = '<div class="empty">No entries match this view.</div>'; return; }
    list.forEach(function (book) { box.appendChild(bookCard(book)); });
  }

  function bookCardHtml(book) {
    const cover = book.CoverUrl ? '<img class="cover" src="' + esc(book.CoverUrl) + '" alt="">' : '<div class="cover"></div>';
    return cover + '<div><div class="title">' + esc(book.Title || "Untitled") + '</div>' +
      '<div class="meta">' + esc(book.Author || "Unknown author") + '</div>' +
      '<div class="meta">' + esc([book.Status, book.Type, book.Genre].filter(Boolean).join(" / ")) + '</div>' +
      '<div class="meta">Rating ' + esc(book.Rating || "0") + " / Reread " + esc(book.Rereadability || "0") + '</div>' +
      '<div class="tag-row">' + tagsOf(book).slice(0, 4).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") + "</div></div>";
  }

  function bookCard(book) {
    const btn = document.createElement("button");
    btn.className = "book";
    btn.addEventListener("click", function () { openBook(book.ID); });
    btn.innerHTML = bookCardHtml(book);
    return btn;
  }

  // ── Home ─────────────────────────────────────────────────────────────
  function renderHome() {
    const completed = state.data.filter(function (b) { return b.Status === "Completed"; });
    setPick("pickWeek", state.data[0]);
    setPick("pickMonth", completed[0] || state.data[1]);
    setPick("pickYear", state.data.slice().sort(function (a, b) { return Number(b.Rating || 0) - Number(a.Rating || 0); })[0]);
    setPick("pickReread", state.data.slice().sort(function (a, b) { return Number(b.Rereadability || 0) - Number(a.Rereadability || 0); })[0]);
    renderHomeAction();
  }

  function setPick(id, book) {
    byId(id).innerHTML = book
      ? '<button class="book" type="button" onclick="ReadingHubApp.openBook(\'' + esc(book.ID) + '\')">' + bookCardHtml(book) + "</button>"
      : '<div class="empty">No data yet.</div>';
  }

  function renderHomeAction() {
    const raw = byId("homeSearch").value.trim();
    const q = raw.toLowerCase();
    const btn = byId("homeAction");
    if (!q) { btn.classList.add("hidden"); return; }
    btn.classList.remove("hidden");
    const book = findBook(q);
    if (!book) { btn.textContent = "✍️ Let the Author Cook!"; return; }
    if (book.Status === "Reading" || book.Status === "Queued") { btn.textContent = "🍽️ Dinner is Served!"; return; }
    if (book.Status === "Completed") { btn.textContent = "🔥 Oh... the author ATE!"; return; }
    btn.classList.add("hidden");
  }

  function findBook(q) {
    return state.data.find(function (b) { return [b.Title, b.Author, b.Link, b.Tags].join(" ").toLowerCase().indexOf(q) > -1; });
  }
  function looksLikeUrl(value) { return /^https?:\/\//i.test(value) || /^www\./i.test(value); }

  function handleHomeAction() {
    const raw = byId("homeSearch").value.trim();
    const q = raw.toLowerCase();
    const book = findBook(q);
    if (!book) {
      showTab("add");
      if (looksLikeUrl(raw)) {
        byId("link").value = /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
        byId("title").value = "";
        byId("link").focus();
      } else {
        byId("title").value = raw;
        byId("link").value = "";
        byId("title").focus();
      }
      return;
    }
    if (book.Status === "Completed") { incrementReread(book.ID); return; }
    if (book.Status === "Reading" || book.Status === "Queued") { openBook(book.ID); }
  }

  // ── Tags ─────────────────────────────────────────────────────────────
  function tagIndex() {
    const map = {};
    state.data.forEach(function (book) {
      tagsOf(book).forEach(function (tag) {
        if (!map[tag]) map[tag] = [];
        map[tag].push(book);
      });
    });
    return map;
  }

  function renderTagsPage() {
    const map = tagIndex();
    const q = byId("tagSearch").value.toLowerCase().trim();
    let tags = Object.keys(map).filter(function (tag) { return tag.toLowerCase().indexOf(q) > -1; });
    tags = byId("tagSort").value === "alpha"
      ? tags.sort()
      : tags.sort(function (a, b) { return map[b].length - map[a].length; });
    byId("tagList").innerHTML = "";
    tags.forEach(function (tag) {
      const btn = document.createElement("button");
      btn.className = "chip";
      btn.textContent = tag + " (" + map[tag].length + ")";
      btn.addEventListener("click", function () { renderTagBooks(tag, map[tag]); });
      byId("tagList").appendChild(btn);
    });
    if (!tags.length) byId("tagList").innerHTML = '<div class="empty">No tags found.</div>';
  }

  function renderTagBooks(tag, books) {
    byId("tagBooks").innerHTML = '<div class="section-title">' + esc(tag) + "</div>";
    books.forEach(function (book) { byId("tagBooks").appendChild(bookCard(book)); });
  }

  function renderTagSuggestions() {
    const map = tagIndex();
    const tags = Object.keys(map).sort(function (a, b) { return map[b].length - map[a].length; }).slice(0, 12);
    const box = byId("suggestedTags");
    box.innerHTML = "";
    tags.forEach(function (tag) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tag";
      btn.textContent = tag;
      btn.addEventListener("click", function () { addTag(tag); });
      box.appendChild(btn);
    });
    renderSelectedTags();
  }

  // ── Add / edit form helpers ──────────────────────────────────────────
  function renderStatusButtons() {
    const box = byId("statusButtons");
    box.innerHTML = "";
    entryStatuses.forEach(function (status) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = status;
      btn.addEventListener("click", function () { state.entryStatus = status; renderStatusButtons(); });
      btn.classList.toggle("active", (state.entryStatus || "Queued") === status);
      box.appendChild(btn);
    });
  }

  function renderRatingButtons() {
    const box = byId("ratingButtons");
    box.innerHTML = "";
    for (let i = 1; i <= 5; i++) {
      (function (value) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip";
        btn.textContent = value + " star";
        btn.addEventListener("click", function () { state.rating = value; renderRatingButtons(); });
        btn.classList.toggle("active", state.rating === value);
        box.appendChild(btn);
      })(i);
    }
  }

  function renderFavoriteButton() {
    byId("favoriteBtn").textContent = "Favorite: " + (state.favorite ? "Yes" : "No");
    byId("favoriteBtn").classList.toggle("active", state.favorite);
  }

  function tagKeydown(event) {
    if (event.key === "Enter" || event.key === ",") { event.preventDefault(); finalizeTagInput(); }
  }
  function finalizeTagInput() {
    const input = byId("tagInput");
    input.value.split(",").forEach(addTag);
    input.value = "";
  }
  function addTag(tag) {
    tag = text(tag).trim();
    if (!tag) return;
    if (!state.selectedTags.some(function (t) { return t.toLowerCase() === tag.toLowerCase(); })) state.selectedTags.push(tag);
    renderSelectedTags();
  }
  function renderSelectedTags() {
    const box = byId("selectedTags");
    box.innerHTML = "";
    state.selectedTags.forEach(function (tag) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tag active";
      btn.textContent = tag + " x";
      btn.addEventListener("click", function () {
        state.selectedTags = state.selectedTags.filter(function (t) { return t !== tag; });
        renderSelectedTags();
      });
      box.appendChild(btn);
    });
  }

  function collectForm(prefix) {
    const current = byId(prefix + "current") ? byId(prefix + "current").value.trim() : byId("current").value.trim();
    const total = byId(prefix + "total") ? byId(prefix + "total").value.trim() : byId("total").value.trim();
    return {
      Title: byId(prefix + "title").value.trim(),
      Author: byId(prefix + "author").value.trim(),
      Type: byId(prefix + "type").value.trim(),
      Genre: byId(prefix + "genre").value.trim(),
      Couple: byId(prefix + "couple").value.trim(),
      Status: state.entryStatus || "Queued",
      Rating: state.rating || "",
      Progress: total ? current + "/" + total : current,
      Tags: state.selectedTags.join(", "),
      Favorite: state.favorite,
      CoverUrl: byId(prefix + "cover").value.trim(),
      Link: byId(prefix + "link").value.trim(),
      Notes: byId(prefix + "notes").value.trim()
    };
  }

  function resetAddForm() {
    byId("entryForm").reset();
    state.rating = 0;
    state.favorite = false;
    state.entryStatus = "Queued";
    state.selectedTags = [];
    renderStatusButtons();
    renderRatingButtons();
    renderFavoriteButton();
    renderSelectedTags();
  }

  function saveNewEntry(event) {
    event.preventDefault();
    finalizeTagInput();
    const entry = collectForm("");
    showLoader("Saving...");
    API.addEntry(entry).then(function () {
      hideLoader();
      resetAddForm();
      showTab("library");
      toast("Entry saved.");
      load();
    }).catch(function (err) {
      hideLoader();
      toast(err.message || "Could not save that entry.");
    });
  }

  // ── Metadata autofill ────────────────────────────────────────────────
  function initMetadataAutofill() {
    const btn = byId("detectMetadataBtn");
    if (!btn) return;
    btn.addEventListener("click", function () {
      const url = byId("link").value.trim();
      if (!url) { toast("Paste a link first."); return; }
      showLoader("Reading page details...");
      Metadata.fetchRemoteMetadata(url).then(function (meta) {
        hideLoader();
        if (meta.title) byId("title").value = meta.title;
        if (meta.cover) byId("cover").value = meta.cover;
        if (meta.author) byId("author").value = meta.author;
        const chapter = Metadata.guessChapterFromUrl(url);
        if (chapter) byId("current").value = chapter;
        toast("Filled in what I could find — double check before saving.");
      }).catch(function () {
        hideLoader();
        toast("Could not read that page automatically.");
      });
    });
  }

  // ── Modal (view / edit / delete) ────────────────────────────────────
  function openBook(id) {
    state.currentId = id;
    state.edit = false;
    renderModal();
    byId("bookModal").classList.add("active");
    const book = currentBook();
    if (book) Storage.recordOpened(book);
  }
  function currentBook() { return state.data.find(function (b) { return b.ID === state.currentId; }); }
  function closeModal() { byId("bookModal").classList.remove("active"); state.currentId = null; }

  function renderModal() {
    const b = currentBook();
    if (!b) return;
    byId("modalLabel").textContent = b.Title || "Entry";
    byId("viewMode").classList.toggle("hidden", state.edit);
    byId("editMode").classList.toggle("hidden", !state.edit);
    byId("saveEdit").classList.toggle("hidden", !state.edit);
    byId("editToggle").textContent = state.edit ? "Cancel" : "Edit";
    if (state.edit) renderEditForm(b); else renderView(b);
  }

  function renderView(b) {
    const cover = b.CoverUrl ? '<img class="cover" src="' + esc(b.CoverUrl) + '" alt="">' : '<div class="cover"></div>';
    byId("viewMode").innerHTML = cover + "<div><h2>" + esc(b.Title || "Untitled") + "</h2>" +
      '<p class="meta">' + esc(b.Author || "Unknown author") + "</p>" +
      "<p>" + esc([b.Type, b.Genre, b.Couple].filter(Boolean).join(" / ")) + "</p>" +
      "<p>Status: " + esc(b.Status || "-") + "</p>" +
      "<p>Rating: " + esc(b.Rating || "0") + " / Rereadability: " + esc(b.Rereadability || "0") + "</p>" +
      "<p>Progress: " + esc(b.Progress || "-") + "</p>" +
      '<div class="tag-row">' + tagsOf(b).map(function (t) { return '<span class="tag">' + esc(t) + "</span>"; }).join("") + "</div>" +
      (b.Link ? '<p><a class="ghost" style="display:inline-flex;align-items:center;text-decoration:none" target="_blank" href="' + esc(b.Link) + '">Open link</a></p>' : "") +
      '<div class="section-title">Notes</div><p>' + esc(b.Notes || "No notes yet.") + "</p></div>";
  }

  function renderEditForm(b) {
    state.entryStatus = b.Status || "Queued";
    state.rating = Number(b.Rating || 0);
    state.favorite = isFav(b);
    state.selectedTags = tagsOf(b);
    const progress = text(b.Progress).split("/");
    byId("editMode").innerHTML =
      '<input id="etitle" placeholder="Title" value="' + esc(b.Title) + '">' +
      '<input id="eauthor" placeholder="Author" value="' + esc(b.Author) + '">' +
      '<div class="split"><input id="etype" placeholder="Type" value="' + esc(b.Type) + '"><input id="egenre" placeholder="Genre" value="' + esc(b.Genre) + '"></div>' +
      '<input id="ecouple" placeholder="Couple" value="' + esc(b.Couple) + '">' +
      '<div class="split"><input id="ecurrent" placeholder="Current chapter" value="' + esc(progress[0] || "") + '"><input id="etotal" placeholder="Total chapters" value="' + esc(progress[1] || "") + '"></div>' +
      '<input id="ecover" placeholder="Cover URL" value="' + esc(b.CoverUrl) + '">' +
      '<input id="elink" placeholder="Link" value="' + esc(b.Link) + '">' +
      '<textarea id="enotes" placeholder="Notes">' + esc(b.Notes) + "</textarea>" +
      '<input id="etagInput" placeholder="Tags, separated by commas">' +
      '<div id="eselectedTags" class="tag-row"></div>' +
      '<div id="estatusButtons" class="chips"></div>' +
      '<div id="eratingButtons" class="chips"></div>' +
      '<button type="button" id="efavoriteBtn" class="ghost"></button>';

    byId("etagInput").addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === ",") { e.preventDefault(); e.target.value.split(",").forEach(addTag); e.target.value = ""; renderEditSelectedTags(); }
    });
    byId("etagInput").addEventListener("blur", function (e) {
      e.target.value.split(",").forEach(addTag); e.target.value = ""; renderEditSelectedTags();
    });
    renderEditStatusButtons();
    renderEditRatingButtons();
    renderEditFavorite();
    renderEditSelectedTags();
  }

  function renderEditStatusButtons() {
    const box = byId("estatusButtons");
    box.innerHTML = "";
    entryStatuses.forEach(function (status) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip";
      btn.textContent = status;
      btn.classList.toggle("active", state.entryStatus === status);
      btn.addEventListener("click", function () { state.entryStatus = status; renderEditStatusButtons(); });
      box.appendChild(btn);
    });
  }
  function renderEditRatingButtons() {
    const box = byId("eratingButtons");
    box.innerHTML = "";
    for (let i = 1; i <= 5; i++) {
      (function (value) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "chip";
        btn.textContent = value + " star";
        btn.classList.toggle("active", state.rating === value);
        btn.addEventListener("click", function () { state.rating = value; renderEditRatingButtons(); });
        box.appendChild(btn);
      })(i);
    }
  }
  function renderEditFavorite() {
    byId("efavoriteBtn").textContent = "Favorite: " + (state.favorite ? "Yes" : "No");
    byId("efavoriteBtn").onclick = function () { state.favorite = !state.favorite; renderEditFavorite(); };
  }
  function renderEditSelectedTags() {
    const box = byId("eselectedTags");
    if (!box) return;
    box.innerHTML = "";
    state.selectedTags.forEach(function (tag) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tag active";
      btn.textContent = tag + " x";
      btn.onclick = function () { state.selectedTags = state.selectedTags.filter(function (t) { return t !== tag; }); renderEditSelectedTags(); };
      box.appendChild(btn);
    });
  }

  function toggleEditMode() { state.edit = !state.edit; renderModal(); }

  function saveEditedEntry() {
    const b = currentBook();
    if (!b) return;
    const updated = collectForm("e");
    updated.ID = b.ID;
    showLoader("Saving...");
    API.updateEntry(updated).then(function () {
      hideLoader();
      state.edit = false;
      closeModal();
      toast("Changes saved.");
      load();
    }).catch(function (err) {
      hideLoader();
      toast(err.message || "Could not save changes.");
    });
  }

  function confirmDelete() {
    if (!state.currentId) return;
    showLoader("Deleting...");
    API.deleteEntry(state.currentId).then(function () {
      hideLoader();
      byId("confirmModal").classList.remove("active");
      closeModal();
      toast("Entry deleted.");
      load();
    }).catch(function (err) {
      hideLoader();
      toast(err.message || "Could not delete that entry.");
    });
  }

  function showRereadFire() {
    const wrap = document.querySelector(".home-action-wrap") || document.body;
    const pop = document.createElement("div");
    pop.className = "reread-fire";
    pop.innerHTML = "<span>🔥</span><span>+1 Reread Stats Up!</span>";
    wrap.appendChild(pop);
    setTimeout(function () { pop.remove(); }, 1400);
  }

  function incrementReread(id) {
    showLoader("Saving...");
    API.incrementRereadability(id).then(function () {
      hideLoader();
      showRereadFire();
      toast("+1 Reread Stats Up!");
      load();
    }).catch(function (err) {
      hideLoader();
      toast(err.message || "Could not update that.");
    });
  }

  // ── Settings modal (API URL / token only) ───────────────────────────
  function openSettings() {
    const config = API.getConfig();
    byId("settingsApiUrl").value = config.API_URL || "";
    byId("settingsApiToken").value = config.API_TOKEN || "";
    byId("settingsModal").classList.add("active");
  }

  function initSettings() {
    byId("settingsBtn").addEventListener("click", openSettings);
    byId("closeSettings").addEventListener("click", function () { byId("settingsModal").classList.remove("active"); });
    byId("settingsSave").addEventListener("click", function () {
      API.setConfig({ API_URL: byId("settingsApiUrl").value.trim(), API_TOKEN: byId("settingsApiToken").value.trim() });
      byId("settingsModal").classList.remove("active");
      toast("Settings saved.");
      load();
    });
  }

  // ── Init ─────────────────────────────────────────────────────────────
  function init() {
    document.querySelectorAll(".tab").forEach(function (btn) {
      btn.addEventListener("click", function () { showTab(btn.dataset.tab); });
    });
    byId("search").addEventListener("input", renderLibrary);
    byId("sortBy").addEventListener("change", renderLibrary);
    byId("tagSearch").addEventListener("input", renderTagsPage);
    byId("tagSort").addEventListener("change", renderTagsPage);
    byId("homeSearch").addEventListener("input", renderHomeAction);
    byId("homeAction").addEventListener("click", handleHomeAction);
    byId("favoriteBtn").addEventListener("click", function () { state.favorite = !state.favorite; renderFavoriteButton(); });
    byId("tagInput").addEventListener("keydown", tagKeydown);
    byId("tagInput").addEventListener("blur", finalizeTagInput);
    byId("entryForm").addEventListener("submit", saveNewEntry);
    byId("closeModal").addEventListener("click", closeModal);
    byId("editToggle").addEventListener("click", toggleEditMode);
    byId("saveEdit").addEventListener("click", saveEditedEntry);
    byId("deleteEntry").addEventListener("click", function () { byId("confirmModal").classList.add("active"); });
    byId("cancelDelete").addEventListener("click", function () { byId("confirmModal").classList.remove("active"); });
    byId("confirmDelete").addEventListener("click", confirmDelete);

    renderFilterButtons();
    renderStatusButtons();
    renderRatingButtons();
    initMetadataAutofill();
    initSettings();

    if (!API.isConfigured()) API.ensureConfig();
    load();
  }

  window.addEventListener("load", init);

  // Exposed for inline onclick handlers (book-of-the-week/month/year cards)
  window.ReadingHubApp = { openBook: openBook };
})();
