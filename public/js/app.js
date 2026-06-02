function showToast(message, isError = false) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = message;
  el.style.background = isError ? '#b3261e' : '#2d2a26';
  el.classList.add('visible');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove('visible'), 3000);
}

function coverUrl(path) {
  if (!path) return '';
  return path.startsWith('/') ? path : `/${path}`;
}

let currentUser = null;
let myImages = [];
let editingId = null;

function renderAuthBar() {
  const bar = document.getElementById('authBar');
  if (!bar || !currentUser) return;
  bar.innerHTML = `
    <span class="auth-user">${escapeHtml(currentUser.name)} · ${escapeHtml(currentUser.role_name)}</span>
    <a href="/login.html" class="btn btn--small" id="logoutBtn">Выйти</a>
  `;
  document.getElementById('logoutBtn')?.addEventListener('click', (e) => {
    e.preventDefault();
    clearSession();
    window.location.href = '/login.html';
  });
}

async function requireSession() {
  const saved = getSession();
  if (!saved?.id) {
    window.location.href = '/login.html';
    return false;
  }

  try {
    setCurrentUserId(saved.id);
    currentUser = await Api.me();
    setSession(currentUser);
  } catch {
    clearSession();
    window.location.href = '/login.html';
    return false;
  }

  renderAuthBar();
  return true;
}

function escapeHtml(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function canDeletePostcard(card) {
  if (!currentUser || currentUser.role === 'viewer') return false;
  if (currentUser.role === 'admin') return true;
  return Number(card.user_id) === Number(currentUser.id);
}

function syncDeleteButton() {
  const btn = document.getElementById('deleteBtn');
  if (!btn) return;
  if (editingId) {
    btn.removeAttribute('hidden');
  } else {
    btn.setAttribute('hidden', '');
  }
}

async function deletePostcardById(id) {
  if (!confirm('Удалить эту открытку?')) return;
  try {
    await Api.deletePostcard(id);
    if (editingId === id) {
      editingId = null;
      applyForm({ title: '', body_text: '', is_public: false });
      document.querySelectorAll('.image-picker img').forEach((i) => i.classList.remove('selected'));
      updatePreview();
      syncDeleteButton();
    }
    showToast('Открытка удалена');
    if (document.getElementById('myPostcardsList')) {
      await loadEditorLists();
    }
    if (document.getElementById('galleryGrid')) {
      await loadGallery();
    }
  } catch (err) {
    showToast(err.message, true);
  }
}

function updatePreview() {
  const title = document.getElementById('title')?.value || 'Заголовок';
  const body = document.getElementById('bodyText')?.value || 'Текст поздравления…';
  const coverEl = document.getElementById('previewCover');
  const titleEl = document.getElementById('previewTitle');
  const bodyEl = document.getElementById('previewBody');

  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.textContent = body;

  const selected = document.querySelector('.image-picker img.selected');
  if (coverEl) {
    if (selected?.dataset.src) {
      coverEl.style.backgroundImage = `url(${selected.dataset.src})`;
      coverEl.textContent = '';
    } else {
      coverEl.style.backgroundImage = '';
      coverEl.textContent = 'Обложка не выбрана';
    }
  }
}

function readForm() {
  return {
    title: document.getElementById('title')?.value?.trim() || '',
    body_text: document.getElementById('bodyText')?.value?.trim() || '',
    is_public: document.getElementById('isPublic')?.checked || false,
    cover_image_id: document.querySelector('.image-picker img.selected')?.dataset
      .id
      ? Number(document.querySelector('.image-picker img.selected').dataset.id)
      : null,
  };
}

function applyForm(data) {
  const title = document.getElementById('title');
  const body = document.getElementById('bodyText');
  const pub = document.getElementById('isPublic');
  if (title) title.value = data.title || '';
  if (body) body.value = data.body_text || '';
  if (pub) pub.checked = Boolean(data.is_public);
  if (data.cover_image_id) {
    document.querySelectorAll('.image-picker img').forEach((img) => {
      img.classList.toggle('selected', Number(img.dataset.id) === data.cover_image_id);
    });
  }
  updatePreview();
}

async function loadImages() {
  const picker = document.getElementById('imagePicker');
  if (!picker) return;

  try {
    myImages = await Api.getImages();
    picker.innerHTML =
      myImages.length === 0
        ? '<p class="hint">Загрузите свою первую обложку</p>'
        : myImages
            .map(
              (img) =>
                `<img src="${coverUrl(img.storage_path)}" alt="" data-id="${img.id}" data-src="${coverUrl(img.storage_path)}" />`
            )
            .join('');

    picker.querySelectorAll('img').forEach((img) => {
      img.addEventListener('click', () => {
        picker.querySelectorAll('img').forEach((i) => i.classList.remove('selected'));
        img.classList.add('selected');
        updatePreview();
      });
    });
  } catch (e) {
    picker.innerHTML = `<p class="hint">${escapeHtml(e.message)}</p>`;
  }
}

async function initEditorPage() {
  if (!(await requireSession())) return;

  if (currentUser.role === 'viewer') {
    window.location.href = '/gallery.html';
    return;
  }

  ['title', 'bodyText'].forEach((id) => {
    document.getElementById(id)?.addEventListener('input', updatePreview);
  });

  document.getElementById('uploadForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const file = document.getElementById('fileInput')?.files?.[0];
    if (!file) return;
    try {
      await Api.uploadImage(file);
      showToast('Изображение загружено');
      document.getElementById('fileInput').value = '';
      await loadImages();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('saveBtn')?.addEventListener('click', async () => {
    const data = readForm();
    if (!data.title || !data.body_text) {
      showToast('Заполните заголовок и текст', true);
      return;
    }
    try {
      if (editingId) {
        await Api.updatePostcard(editingId, data);
      } else {
        const saved = await Api.createPostcard(data);
        editingId = saved.id;
      }
      syncDeleteButton();
      showToast('Открытка сохранена');
      await loadEditorLists();
    } catch (err) {
      showToast(err.message, true);
    }
  });

  document.getElementById('newBtn')?.addEventListener('click', () => {
    editingId = null;
    applyForm({ title: '', body_text: '', is_public: false });
    document.querySelectorAll('.image-picker img').forEach((i) => i.classList.remove('selected'));
    updatePreview();
    syncDeleteButton();
  });

  document.getElementById('deleteBtn')?.addEventListener('click', async () => {
    if (!editingId) return;
    await deletePostcardById(editingId);
  });

  await loadImages();
  await loadEditorLists();
  updatePreview();
}

async function loadEditorLists() {
  const list = document.getElementById('myPostcardsList');
  if (!list) return;

  try {
    const cards = await Api.getMyPostcards();
    if (!cards.length) {
      list.innerHTML = '<p class="empty">Пока нет открыток</p>';
      return;
    }
    list.innerHTML = cards
      .map(
        (c) => `
      <div class="gallery-item" data-id="${c.id}">
        <div class="preview">
          <div class="preview__cover" style="${c.cover_path ? `background-image:url(${coverUrl(c.cover_path)})` : ''}"></div>
          <div class="preview__body">
            <div class="preview__title">${escapeHtml(c.title)}</div>
            ${escapeHtml(c.body_text.slice(0, 80))}${c.body_text.length > 80 ? '…' : ''}
          </div>
        </div>
        <h3>${escapeHtml(c.title)}</h3>
        <p class="meta">${c.is_public ? 'Публичная' : 'Приватная'} · ${escapeHtml(c.author_name)}</p>
        <button type="button" class="btn btn--danger btn--small delete-card-btn">Удалить</button>
      </div>`
      )
      .join('');

    list.querySelectorAll('.delete-card-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.closest('.gallery-item')?.dataset.id);
        if (id) deletePostcardById(id);
      });
    });

    list.querySelectorAll('.gallery-item').forEach((item) => {
      item.addEventListener('click', async () => {
        const id = Number(item.dataset.id);
        try {
          const card = await Api.getPostcard(id);
          editingId = card.id;
          applyForm({
            title: card.title,
            body_text: card.body_text,
            is_public: card.is_public,
            cover_image_id: card.cover_image_id,
          });
          if (card.cover_path) {
            setTimeout(() => {
              const img = document.querySelector(
                `.image-picker img[data-id="${card.cover_image_id}"]`
              );
              if (img) {
                document
                  .querySelectorAll('.image-picker img')
                  .forEach((i) => i.classList.remove('selected'));
                img.classList.add('selected');
                updatePreview();
              }
            }, 100);
          }
          syncDeleteButton();
          showToast('Открытка загружена в редактор');
        } catch (e) {
          showToast(e.message, true);
        }
      });
    });
  } catch (e) {
    list.innerHTML = `<p class="empty">${escapeHtml(e.message)}</p>`;
  }
}

async function initGalleryPage() {
  if (!(await requireSession())) return;
  await loadGallery();
}

async function loadGallery() {
  const grid = document.getElementById('galleryGrid');
  if (!grid) return;
  try {
    const cards = await Api.getPostcards();
    if (!cards.length) {
      grid.innerHTML = '<p class="empty">Нет доступных открыток</p>';
      return;
    }
    grid.innerHTML = cards
      .map(
        (c) => `
      <article class="gallery-item card" data-id="${c.id}">
        <div class="preview">
          <div class="preview__cover" style="${c.cover_path ? `background-image:url(${coverUrl(c.cover_path)})` : ''}"></div>
          <div class="preview__body">
            <div class="preview__title">${escapeHtml(c.title)}</div>
            ${escapeHtml(c.body_text)}
          </div>
        </div>
        <h3>${escapeHtml(c.title)}</h3>
        <p class="meta">${escapeHtml(c.author_name)} · ${c.is_public ? 'публичная' : 'приватная'}</p>
        ${
          canDeletePostcard(c)
            ? '<button type="button" class="btn btn--danger btn--small delete-card-btn">Удалить</button>'
            : ''
        }
      </article>`
      )
      .join('');

    grid.querySelectorAll('.delete-card-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.closest('.gallery-item')?.dataset.id);
        if (id) deletePostcardById(id);
      });
    });
  } catch (e) {
    grid.innerHTML = `<p class="empty">${escapeHtml(e.message)}</p>`;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.body.dataset.page === 'editor') {
    initEditorPage();
  } else if (document.body.dataset.page === 'gallery') {
    initGalleryPage();
  }
});
