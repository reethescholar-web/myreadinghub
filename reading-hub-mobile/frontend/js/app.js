/**
 * App module — main application controller.
 *
 * Central hub that initializes all modules, manages application state,
 * and handles UI rendering. This preserves ALL existing functionality
 * from the original monolithic script while integrating the new modular
 * architecture.
 *
 * State flow:
 *   1. init() is called on window load
 *   2. load() fetches data from Google Sheets via api module
 *   3. Data is cached locally via storage module
 *   4. renderAll() updates all views
 *   5. User interactions trigger specific renders or API calls
 */

// ═══════════════════════════════════════════════════════════════════════════
// STATE
// ═══════════════════════════════════════════════════════════════════════════

var state = {
  data: [],
  tab: 'home',
  filter: 'all',
  favOnly: false,
  rating: 0,
  favorite: false,
  selectedTags: [],
  currentId: null,
  edit: false,
  entryStatus: 'Queued'
};

var statuses = ['All', 'Queued', 'Reading', 'Completed', 'Dropped', 'Favorites'];
var entryStatuses = ['Queued', 'Reading', 'Completed', 'Dropped'];
var isOnline = navigator.onLine;

// ═══════════════════════════════════════════════════════════════════════════
// DOM HELPERS
// ═══════════════════════════════════════════════════════════════════════════

function byId(id) { return document.getElementById(id); }

function text(value) { return value == null ? '' : String(value); }

function isFav(book) { return String(book.Favorite).toLowerCase() === 'true'; }

function tagsOf(book) {
  return text(book.Tags).split(',').map(function (t) { return t.trim(); }).filter(Boolean);
}

function esc(value) {
  return text(value).replace(/[&<>"]/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
  });
}

// ═══════════════════════════════════════════════════════════════════════════
// LOADER / TOAST
// ═══════════════════════════════════════════════════════════════════════════

function showLoader(label) {
  byId('loaderText').textContent = label;
  byId('loader').classList.add('active');
}

function hideLoader() {
  byId('loader').classList.remove('active');
}

function toast(message) {
  var el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(function () { el.remove(); }, 1800);
}

// ═══════════════════════════════════════════════════════════════════════════
// INITIALIZATION
// ═══════════════════════════════════════════════════════════════════════════

function init() {
  // Tab navigation
  document.querySelectorAll('.tab').forEach(function (btn) {
    btn.addEventListener('click', function () { showTab(btn.dataset.tab); });
  });

  // Library search & sort
  byId('search').addEventListener('input', renderLibrary);
  byId('sortBy').addEventListener('change', renderLibrary);

  // Tags search & sort
  byId('tagSearch').addEventListener('input', renderTagsPage);
  byId('tagSort').addEventListener('change', renderTagsPage);

  // Home search & action
  byId('homeSearch').addEventListener('input', renderHomeAction);
  byId('homeAction').addEventListener('click', handleHomeAction);

  // Add entry form
  byId('favoriteBtn').addEventListener('click', function () {
    state.favorite = !state.favorite;
    renderFavoriteButton();
  });
  byId('tagInput').addEventListener('keydown', tagKeydown);
  byId('tagInput').addEventListener('blur', finalizeTagInput);
  byId('entryForm').addEventListener('submit', saveNewEntry);

  // Book modal
  byId('closeModal').addEventListener('click', closeModal);
  byId('editToggle').addEventListener('click', toggleEditMode);
  byId('saveEdit').addEventListener('click', saveEditedEntry);
  byId('deleteEntry').addEventListener('click', function () {
    byId('confirmModal').classList.add('active');
  });
  byId('cancelDelete').addEventListener('click', function () {
    byId('confirmModal').classList.remove('active');
  });
  byId('confirmDelete').addEventListener('click', confirmDelete);

  // Connectivity
  window.addEventListener('online',  handleOnlineStatus);
  window.addEventListener('offline', handleOnlineStatus);

  // PWA setup
  registerServiceWorker();
  setupConnectivityListeners(function (online) {
    if (online && state.data.length > 0) load();
  });

  // Browser module
  Browser.init();

  // Render UI
  renderFilterButtons();
  renderStatusButtons();
  renderRatingButtons();

  // Load data
  load();

  // Handle any shared URL from native layer
  handleNativeSharedData();

  // Pull-to-refresh
  setupPullToRefresh();
}

// ═══════════════════════════════════════════════════════════════════════════
// DATA LOADING
// ═══════════════════════════════════════════════════════════════════════════

async function load() {
  showLoader('Loading library...');
  try {
    state.data = await api('getEntries') || [];
    cacheLocally(state.data);
    renderAll();
  } catch (err) {
    console.warn('API fetch failed, trying cache:', err.message);
    var cached = loadCached();
    if (cached && cached.length > 0) {
      state.data = cached;
      renderAll();
      toast('Showing cached data');
    } else {
      toast(err.message || 'Failed to load library');
    }
  } finally {
    hideLoader();
  }
}

function renderAll() {
  renderStats();
  renderHome();
  renderLibrary();
  renderTagSuggestions();
  renderTagsPage();
}

// ═══════════════════════════════════════════════════════════════════════════
// TAB NAVIGATION
// ═══════════════════════════════════════════════════════════════════════════

function showTab(tab) {
  state.tab = tab;
  document.querySelectorAll('.tab').forEach(function (b) {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  document.querySelectorAll('.view').forEach(function (v) {
    v.classList.toggle('active', v.id === tab);
  });

  // Refresh browser history/quick links when switching to browser tab
  if (tab === 'browser') {
    Browser.renderHistory();
    Browser.renderQuickLinks();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// STATS
// ═══════════════════════════════════════════════════════════════════════════

function renderStats() {
  byId('totalCount').textContent = state.data.length;
  byId('readingCount').textContent = state.data.filter(function (b) { return b.Status === 'Reading'; }).length;
  byId('favoriteCount').textContent = state.data.filter(isFav).length;
}

// ═══════════════════════════════════════════════════════════════════════════
// FILTERS & LIBRARY
// ═══════════════════════════════════════════════════════════════════════════

function renderFilterButtons() {
  byId('filters').innerHTML = '';
  statuses.forEach(function (status) {
    var btn = document.createElement('button');
    btn.className = 'chip';
    btn.textContent = status;
    btn.addEventListener('click', function () {
      state.filter = status === 'Favorites' ? 'all' : status.toLowerCase();
      state.favOnly = status === 'Favorites';
      renderFilterButtons();
      renderLibrary();
    });
    btn.classList.toggle('active',
      (status === 'Favorites' && state.favOnly) || status.toLowerCase() === state.filter);
    byId('filters').appendChild(btn);
  });
}

function filteredData() {
  var q = byId('search') ? byId('search').value.toLowerCase().trim() : '';
  var list = state.data.slice();

  if (state.favOnly) list = list.filter(isFav);
  if (state.filter !== 'all') {
    list = list.filter(function (b) {
      return text(b.Status).toLowerCase() === state.filter;
    });
  }
  if (q) {
    list = list.filter(function (b) {
      return [b.Title, b.Author, b.Type, b.Genre, b.Couple, b.Tags, b.Link, b.Notes]
        .join(' ').toLowerCase().indexOf(q) > -1;
    });
  }

  var sort = byId('sortBy') ? byId('sortBy').value : 'title';
  list.sort(function (a, b) {
    if (sort === 'rating') return Number(b.Rating || 0) - Number(a.Rating || 0);
    if (sort === 'reread') return Number(b.Rereadability || 0) - Number(a.Rereadability || 0);
    if (sort === 'recent') return text(b.DateAdded).localeCompare(text(a.DateAdded));
    return text(a.Title).localeCompare(text(b.Title));
  });

  return list;
}

function renderLibrary() {
  var list = filteredData();
  var box = byId('libraryList');
  box.innerHTML = '';

  if (!list.length) {
    box.innerHTML = '<div class="empty">No entries match this view.</div>';
    return;
  }

  list.forEach(function (book) {
    box.appendChild(bookCard(book));
  });
}

function bookCard(book) {
  var btn = document.createElement('button');
  btn.className = 'book';
  btn.addEventListener('click', function () { openBook(book.ID); });

  var coverHtml = book.CoverUrl
    ? '<img class="cover" src="' + esc(book.CoverUrl) + '" alt="" loading="lazy">'
    : '<div class="cover"></div>';

  btn.innerHTML = coverHtml +
    '<div>' +
      '<div class="title">' + esc(book.Title || 'Untitled') + '</div>' +
      '<div class="meta">' + esc(book.Author || 'Unknown author') + '</div>' +
      '<div class="meta">' + esc([book.Status, book.Type, book.Genre].filter(Boolean).join(' / ')) + '</div>' +
      '<div class="meta">Rating ' + esc(book.Rating || '0') + ' / Reread ' + esc(book.Rereadability || '0') + '</div>' +
      '<div class="tag-row">' +
        tagsOf(book).slice(0, 4).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') +
      '</div>' +
    '</div>';

  return btn;
}

// ═══════════════════════════════════════════════════════════════════════════
// HOME
// ═══════════════════════════════════════════════════════════════════════════

function renderHome() {
  var completed = state.data.filter(function (b) { return b.Status === 'Completed'; });
  setPick('pickWeek', state.data[0]);
  setPick('pickMonth', completed[0] || state.data[1]);
  setPick('pickYear',
    state.data.slice().sort(function (a, b) {
      return Number(b.Rating || 0) - Number(a.Rating || 0);
    })[0]
  );
  setPick('pickReread',
    state.data.slice().sort(function (a, b) {
      return Number(b.Rereadability || 0) - Number(a.Rereadability || 0);
    })[0]
  );
  renderHomeAction();
  renderContinueReading();
  renderRecentHistory();
}

function setPick(id, book) {
  byId(id).innerHTML = book
    ? '<button class="book" type="button" onclick="openBook(\'' + esc(book.ID) + '\')">' +
      bookCard(book).innerHTML + '</button>'
    : '<div class="empty">No data yet.</div>';
}

function renderContinueReading() {
  var container = byId('continueReading');
  if (!container) return;

  var toRead = getContinueReading(state.data, 3);
  if (toRead.length === 0) {
    container.innerHTML = '<div class="empty">No entries to continue. Add some links to your reading entries!</div>';
    return;
  }

  var html = '<div class="section-title">Continue Reading</div>';
  toRead.forEach(function (book) {
    html += '<div style="margin-bottom:8px">' + bookCard(book).outerHTML + '</div>';
  });
  container.innerHTML = html;

  // Wire up "Open" buttons for books with links
  toRead.forEach(function (book) {
    var cards = container.querySelectorAll('.book');
    // Find the last card (most recently added)
  });
}

function renderRecentHistory() {
  var container = byId('recentHistory');
  if (!container) return;

  var recent = getRecentEntries(state.data, 5);
  if (recent.length === 0) {
    container.innerHTML = '';
    return;
  }

  var html = '<div class="section-title">Recently Read</div>';
  recent.forEach(function (item) {
    html += '<div style="margin-bottom:8px">' + bookCard(item.entry).outerHTML + '</div>';
  });
  container.innerHTML = html;
}

function renderHomeAction() {
  var raw = byId('homeSearch').value.trim();
  var q = raw.toLowerCase();
  var btn = byId('homeAction');

  if (!q) { btn.classList.add('hidden'); return; }
  btn.classList.remove('hidden');

  var book = findBook(q);
  if (!book) { btn.textContent = 'Add to Library'; return; }
  if (book.Status === 'Reading' || book.Status === 'Queued') { btn.textContent = 'Open'; return; }
  if (book.Status === 'Completed') { btn.textContent = 'Reread'; return; }
  btn.classList.add('hidden');
}

function findBook(q) {
  return state.data.find(function (b) {
    return [b.Title, b.Author, b.Link, b.Tags].join(' ').toLowerCase().indexOf(q) > -1;
  });
}

function handleHomeAction() {
  var raw = byId('homeSearch').value.trim();
  var q = raw.toLowerCase();
  var book = findBook(q);

  if (!book) {
    showTab('add');
    if (/^https?:\/\//i.test(raw) || /^www\./i.test(raw)) {
      byId('link').value = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw;
      byId('title').value = '';
      byId('link').focus();
    } else {
      byId('title').value = raw;
      byId('link').value = '';
      byId('title').focus();
    }
    return;
  }

  if (book.Status === 'Completed') {
    incrementReread(book.ID);
    return;
  }

  if (book.Status === 'Reading' || book.Status === 'Queued') {
    // If book has a link, open in browser tab
    if (book.Link) {
      showTab('browser');
      Browser.navigate(book.Link);
    } else {
      openBook(book.ID);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// TAGS
// ═══════════════════════════════════════════════════════════════════════════

function tagIndex() {
  var map = {};
  state.data.forEach(function (book) {
    tagsOf(book).forEach(function (tag) {
      if (!map[tag]) map[tag] = [];
      map[tag].push(book);
    });
  });
  return map;
}

function renderTagsPage() {
  var map = tagIndex();
  var q = byId('tagSearch').value.toLowerCase().trim();
  var tags = Object.keys(map).filter(function (tag) {
    return tag.toLowerCase().indexOf(q) > -1;
  });
  tags.sort(byId('tagSort').value === 'alpha'
    ? undefined
    : function (a, b) { return map[b].length - map[a].length; }
  );

  byId('tagList').innerHTML = '';
  tags.forEach(function (tag) {
    var btn = document.createElement('button');
    btn.className = 'chip';
    btn.textContent = tag + ' (' + map[tag].length + ')';
    btn.addEventListener('click', function () { renderTagBooks(tag, map[tag]); });
    byId('tagList').appendChild(btn);
  });

  if (!tags.length) byId('tagList').innerHTML = '<div class="empty">No tags found.</div>';
}

function renderTagBooks(tag, books) {
  byId('tagBooks').innerHTML = '<div class="section-title">' + esc(tag) + '</div>';
  books.forEach(function (book) {
    byId('tagBooks').appendChild(bookCard(book));
  });
}

function renderTagSuggestions() {
  var map = tagIndex();
  var tags = Object.keys(map)
    .sort(function (a, b) { return map[b].length - map[a].length; })
    .slice(0, 12);

  var box = byId('suggestedTags');
  box.innerHTML = '';
  tags.forEach(function (tag) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tag';
    btn.textContent = tag;
    btn.addEventListener('click', function () { addTag(tag); });
    box.appendChild(btn);
  });
  renderSelectedTags();
}

// ═══════════════════════════════════════════════════════════════════════════
// ADD ENTRY FORM
// ═══════════════════════════════════════════════════════════════════════════

function renderStatusButtons() {
  var box = byId('statusButtons');
  box.innerHTML = '';
  entryStatuses.forEach(function (status) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = status;
    btn.addEventListener('click', function () {
      state.entryStatus = status;
      renderStatusButtons();
    });
    btn.classList.toggle('active', (state.entryStatus || 'Queued') === status);
    box.appendChild(btn);
  });
}

function renderRatingButtons() {
  var box = byId('ratingButtons');
  box.innerHTML = '';
  for (var i = 1; i <= 5; i++) {
    (function (value) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.textContent = value + ' star';
      btn.addEventListener('click', function () { state.rating = value; renderRatingButtons(); });
      btn.classList.toggle('active', state.rating === value);
      box.appendChild(btn);
    })(i);
  }
}

function renderFavoriteButton() {
  byId('favoriteBtn').textContent = 'Favorite: ' + (state.favorite ? 'Yes' : 'No');
  byId('favoriteBtn').classList.toggle('active', state.favorite);
}

function tagKeydown(event) {
  if (event.key === 'Enter' || event.key === ',') {
    event.preventDefault();
    finalizeTagInput();
  }
}

function finalizeTagInput() {
  var input = byId('tagInput');
  input.value.split(',').forEach(addTag);
  input.value = '';
}

function addTag(tag) {
  tag = text(tag).trim();
  if (!tag) return;
  if (!state.selectedTags.some(function (t) { return t.toLowerCase() === tag.toLowerCase(); })) {
    state.selectedTags.push(tag);
  }
  renderSelectedTags();
}

function renderSelectedTags() {
  var box = byId('selectedTags');
  box.innerHTML = '';
  state.selectedTags.forEach(function (tag) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tag active';
    btn.textContent = tag + ' x';
    btn.addEventListener('click', function () {
      state.selectedTags = state.selectedTags.filter(function (t) { return t !== tag; });
      renderSelectedTags();
    });
    box.appendChild(btn);
  });
}

function collectForm(prefix) {
  var current = (byId(prefix + 'current') || byId('current')).value.trim();
  var total   = (byId(prefix + 'total')   || byId('total')).value.trim();

  return {
    Title:    (byId(prefix + 'title')    || byId('title')).value.trim(),
    Author:   (byId(prefix + 'author')   || byId('author')).value.trim(),
    Type:     (byId(prefix + 'type')     || byId('type')).value.trim(),
    Genre:    (byId(prefix + 'genre')    || byId('genre')).value.trim(),
    Couple:   (byId(prefix + 'couple')   || byId('couple')).value.trim(),
    Status:   state.entryStatus || 'Queued',
    Rating:   state.rating || '',
    Progress: total ? current + '/' + total : current,
    Tags:     state.selectedTags.join(', '),
    Favorite: state.favorite,
    CoverUrl: (byId(prefix + 'cover')    || byId('cover')).value.trim(),
    Link:     (byId(prefix + 'link')     || byId('link')).value.trim(),
    Notes:    (byId(prefix + 'notes')    || byId('notes')).value.trim()
  };
}

async function saveNewEntry(event) {
  event.preventDefault();
  finalizeTagInput();
  showLoader('Saving...');

  try {
    var data = collectForm('');
    await api('addEntry', data);
    byId('entryForm').reset();
    state.rating = 0;
    state.favorite = false;
    state.entryStatus = 'Queued';
    state.selectedTags = [];
    renderStatusButtons();
    renderRatingButtons();
    renderFavoriteButton();
    renderSelectedTags();
    await load();
    showTab('library');
    toast('Entry saved.');
  } catch (err) {
    toast(err.message || 'Failed to save entry.');
  } finally {
    hideLoader();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// BOOK MODAL
// ═══════════════════════════════════════════════════════════════════════════

function openBook(id) {
  state.currentId = id;
  state.edit = false;
  renderModal();
  byId('bookModal').classList.add('active');
  recordEntryOpened(id, currentBook() ? currentBook().Title : 'Unknown');
}

function currentBook() {
  return state.data.find(function (b) { return b.ID === state.currentId; });
}

function closeModal() {
  byId('bookModal').classList.remove('active');
  state.currentId = null;
}

function renderModal() {
  var b = currentBook();
  if (!b) return;

  byId('modalLabel').textContent = b.Title || 'Entry';

  byId('viewMode').classList.toggle('hidden', state.edit);
  byId('editMode').classList.toggle('hidden', !state.edit);
  byId('saveEdit').classList.toggle('hidden', !state.edit);
  byId('editToggle').textContent = state.edit ? 'Cancel' : 'Edit';

  if (state.edit) {
    renderEditForm(b);
  } else {
    renderView(b);
  }
}

function renderView(b) {
  var coverHtml = b.CoverUrl
    ? '<img class="cover" src="' + esc(b.CoverUrl) + '" alt="">'
    : '<div class="cover"></div>';

  // "Continue Reading" button for entries with links
  var linkHtml = '';
  if (b.Link) {
    linkHtml = '<p>' +
      '<button class="primary" style="display:inline-flex;align-items:center;gap:6px;text-decoration:none;padding:10px 20px;border-radius:999px" ' +
      'onclick="openEntryLink(\'' + esc(b.Link) + '\')">' +
      'Dinner is Served \uD83C\uDF7D\uFE0F' +
      '</button></p>';
  }

  byId('viewMode').innerHTML = coverHtml +
    '<div>' +
      '<h2>' + esc(b.Title || 'Untitled') + '</h2>' +
      '<p class="meta">' + esc(b.Author || 'Unknown author') + '</p>' +
      '<p>' + esc([b.Type, b.Genre, b.Couple].filter(Boolean).join(' / ')) + '</p>' +
      '<p>Status: ' + esc(b.Status || '-') + '</p>' +
      '<p>Rating: ' + esc(b.Rating || '0') + ' / Rereadability: ' + esc(b.Rereadability || '0') + '</p>' +
      '<p>Progress: ' + esc(b.Progress || '-') + '</p>' +
      '<div class="tag-row">' +
        tagsOf(b).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') +
      '</div>' +
      linkHtml +
      '<div class="section-title">Notes</div>' +
      '<p>' + esc(b.Notes || 'No notes yet.') + '</p>' +
    '</div>';
}

/**
 * Open an entry's link in the in-app browser.
 * This provides the "Continue Reading" experience — clicking
 * "Dinner is Served 🍽️" reopens the page in the browser tab.
 */
function openEntryLink(url) {
  closeModal();
  showTab('browser');
  Browser.navigate(url);
}

function renderEditForm(b) {
  state.entryStatus = b.Status || 'Queued';
  state.rating = Number(b.Rating || 0);
  state.favorite = isFav(b);
  state.selectedTags = tagsOf(b);

  var progress = text(b.Progress).split('/');

  byId('editMode').innerHTML =
    '<input id="etitle" placeholder="Title" value="' + esc(b.Title) + '">' +
    '<input id="eauthor" placeholder="Author" value="' + esc(b.Author) + '">' +
    '<div class="split">' +
      '<input id="etype" placeholder="Type" value="' + esc(b.Type) + '">' +
      '<input id="egenre" placeholder="Genre" value="' + esc(b.Genre) + '">' +
    '</div>' +
    '<input id="ecouple" placeholder="Couple" value="' + esc(b.Couple) + '">' +
    '<div class="split">' +
      '<input id="ecurrent" placeholder="Current chapter" value="' + esc(progress[0] || '') + '">' +
      '<input id="etotal" placeholder="Total chapters" value="' + esc(progress[1] || '') + '">' +
    '</div>' +
    '<input id="ecover" placeholder="Cover URL" value="' + esc(b.CoverUrl) + '">' +
    '<input id="elink" placeholder="Link" value="' + esc(b.Link) + '">' +
    '<textarea id="enotes" placeholder="Notes">' + esc(b.Notes) + '</textarea>' +
    '<input id="etagInput" placeholder="Tags, separated by commas">' +
    '<div id="eselectedTags" class="tag-row"></div>' +
    '<div id="estatusButtons" class="chips"></div>' +
    '<div id="eratingButtons" class="chips"></div>' +
    '<button type="button" id="efavoriteBtn" class="ghost"></button>';

  byId('etagInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      e.target.value.split(',').forEach(addTag);
      e.target.value = '';
      renderEditSelectedTags();
    }
  });
  byId('etagInput').addEventListener('blur', function (e) {
    e.target.value.split(',').forEach(addTag);
    e.target.value = '';
    renderEditSelectedTags();
  });

  renderEditStatusButtons();
  renderEditRatingButtons();
  renderEditFavorite();
  renderEditSelectedTags();
}

function renderEditStatusButtons() {
  var box = byId('estatusButtons');
  box.innerHTML = '';
  entryStatuses.forEach(function (status) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = status;
    btn.classList.toggle('active', state.entryStatus === status);
    btn.addEventListener('click', function () {
      state.entryStatus = status;
      renderEditStatusButtons();
    });
    box.appendChild(btn);
  });
}

function renderEditRatingButtons() {
  var box = byId('eratingButtons');
  box.innerHTML = '';
  for (var i = 1; i <= 5; i++) (function (value) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = value + ' star';
    btn.classList.toggle('active', state.rating === value);
    btn.addEventListener('click', function () { state.rating = value; renderEditRatingButtons(); });
    box.appendChild(btn);
  })(i);
}

function renderEditFavorite() {
  byId('efavoriteBtn').textContent = 'Favorite: ' + (state.favorite ? 'Yes' : 'No');
  byId('efavoriteBtn').onclick = function () {
    state.favorite = !state.favorite;
    renderEditFavorite();
  };
}

function renderEditSelectedTags() {
  var box = byId('eselectedTags');
  if (!box) return;
  box.innerHTML = '';
  state.selectedTags.forEach(function (tag) {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tag active';
    btn.textContent = tag + ' x';
    btn.onclick = function () {
      state.selectedTags = state.selectedTags.filter(function (t) { return t !== tag; });
      renderEditSelectedTags();
    };
    box.appendChild(btn);
  });
}

function toggleEditMode() {
  state.edit = !state.edit;
  renderModal();
}

async function saveEditedEntry() {
  var b = currentBook();
  if (!b) return;

  var updated = collectForm('e');
  updated.ID = b.ID;

  showLoader('Saving...');
  try {
    await api('updateEntry', updated);
    state.edit = false;
    closeModal();
    await load();
    toast('Changes saved.');
  } catch (err) {
    toast(err.message || 'Failed to save changes.');
  } finally {
    hideLoader();
  }
}

async function confirmDelete() {
  if (!state.currentId) return;

  showLoader('Deleting...');
  try {
    await api('deleteEntry', state.currentId);
    byId('confirmModal').classList.remove('active');
    closeModal();
    await load();
    toast('Entry deleted.');
  } catch (err) {
    toast(err.message || 'Failed to delete entry.');
  } finally {
    hideLoader();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// REREAD
// ═══════════════════════════════════════════════════════════════════════════

function showRereadFire() {
  var wrap = document.querySelector('.home-action-wrap') || document.body;
  var pop = document.createElement('div');
  pop.className = 'reread-fire';
  pop.innerHTML = '<span>❤️</span><span>+1 Reread Stats Up!</span>';
  wrap.appendChild(pop);
  setTimeout(function () { pop.remove(); }, 1400);
}

async function incrementReread(id) {
  showLoader('Updating...');
  try {
    await api('incrementRereadability', id);
    showRereadFire();
    await load();
    toast('+1 Reread Stats Up!');
  } catch (err) {
    toast(err.message || 'Failed to update reread count.');
  } finally {
    hideLoader();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// OFFLINE / CONNECTIVITY
// ═══════════════════════════════════════════════════════════════════════════

function handleOnlineStatus() {
  isOnline = navigator.onLine;
  var banner = byId('offlineBanner');
  banner.classList.toggle('active', !isOnline);
  if (isOnline && state.data.length > 0) {
    load();
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// NATIVE SHARE INTENT HANDLER
// ═══════════════════════════════════════════════════════════════════════════

var pendingSharedUrl = null;

function handleNativeSharedData() {
  var sharedUrl = pendingSharedUrl;
  if (!sharedUrl) return;
  pendingSharedUrl = null;

  showTab('add');
  byId('link').value = sharedUrl;

  var existing = state.data.find(function (b) {
    return b.Link && b.Link.toLowerCase() === sharedUrl.toLowerCase();
  });
  if (existing) {
    toast('Already in library! Opening entry...');
    openBook(existing.ID);
    return;
  }

  detectChapterFromUrl(sharedUrl);
  showLoader('Extracting metadata...');

  if (window.AndroidBridge && window.AndroidBridge.extractMetadata) {
    window.AndroidBridge.extractMetadata(sharedUrl);
  } else if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.extractMetadata) {
    window.webkit.messageHandlers.extractMetadata.postMessage(sharedUrl);
  } else {
    fallbackMetadataExtraction(sharedUrl);
  }
}

function fallbackMetadataExtraction(url) {
  var domain = url.replace(/https?:\/\//, '').split('/')[0] || '';
  if (domain) {
    byId('type').value = guessTypeFromUrl(domain);
  }
  hideLoader();
}

// ═══════════════════════════════════════════════════════════════════════════
// PULL TO REFRESH
// ═══════════════════════════════════════════════════════════════════════════

function setupPullToRefresh() {
  var touchStartY = 0;
  var pullThreshold = 80;
  var pulling = false;

  document.addEventListener('touchstart', function (e) {
    if (window.scrollY > 0) return;
    touchStartY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchmove', function (e) {
    if (window.scrollY > 0) { pulling = false; return; }
    var diff = e.touches[0].clientY - touchStartY;

    if (diff > 0) {
      pulling = true;
      var indicator = byId('pullIndicator');
      indicator.classList.add('pulling');
      indicator.textContent = diff > pullThreshold
        ? 'Release to refresh'
        : 'Pull down to refresh';
    }
  }, { passive: true });

  document.addEventListener('touchend', function () {
    if (!pulling) return;
    pulling = false;
    var indicator = byId('pullIndicator');

    if (indicator.textContent === 'Release to refresh') {
      indicator.textContent = 'Refreshing...';
      load().then(function () {
        setTimeout(function () {
          indicator.classList.remove('pulling', 'active');
        }, 500);
      });
    } else {
      indicator.classList.remove('pulling');
    }
  }, { passive: true });
}

// ═══════════════════════════════════════════════════════════════════════════
// EXPOSE GLOBALLY (for inline event handlers in HTML)
// ═══════════════════════════════════════════════════════════════════════════

window.byId = byId;
window.text = text;
window.isFav = isFav;
window.tagsOf = tagsOf;
window.esc = esc;
window.showLoader = showLoader;
window.hideLoader = hideLoader;
window.toast = toast;
window.state = state;
window.showTab = showTab;
window.openBook = openBook;
window.openExternalLink = function (url) {
  window.open(url, '_blank');
};
window.openEntryLink = openEntryLink;
window.incrementReread = incrementReread;
window.getHistory = getHistory;

// ═══════════════════════════════════════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════════════════════════════════════

window.addEventListener('load', init);
