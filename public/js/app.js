const API = '/api';

const token = () => localStorage.getItem('token');
const me = () => { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } };

function authHeaders() {
  return { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token() };
}

function requireAuth() {
  if (!token()) { window.location.href = 'index.html'; return false; }
  return true;
}

function escapeHtml(s = '') {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function timeAgo(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

// AUTH
function switchTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.auth-tab').forEach(b => {
    if (b.textContent.trim().toLowerCase() === tab) b.classList.add('active');
  });
  document.getElementById('login-form').style.display = tab === 'login' ? 'flex' : 'none';
  document.getElementById('register-form').style.display = tab === 'register' ? 'flex' : 'none';
  setMsg('');
}

function setMsg(msg, ok = false) {
  const el = document.getElementById('auth-message');
  if (!el) return;
  el.textContent = msg;
  el.className = 'auth-msg' + (ok ? ' success' : '');
}

async function login() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !password) return setMsg('Email and password required.');
  const btn = document.querySelector('#login-form .btn-primary');
  btn.disabled = true; btn.textContent = 'Logging in...';
  try {
    const res = await fetch(`${API}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (data.success) {
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      window.location.href = 'dashboard.html';
    } else {
      setMsg(data.message || 'Login failed.');
      btn.disabled = false; btn.textContent = 'Login';
    }
  } catch {
    setMsg('Cannot reach server.');
    btn.disabled = false; btn.textContent = 'Login';
  }
}

async function register() {
  const username = document.getElementById('reg-username').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  if (!username || !email || !password) return setMsg('All fields required.');
  const btn = document.querySelector('#register-form .btn-primary');
  btn.disabled = true; btn.textContent = 'Creating...';
  try {
    const res = await fetch(`${API}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (data.success) {
      setMsg('Account created! Please log in.', true);
      switchTab('login');
    } else {
      setMsg(data.message || 'Registration failed.');
    }
    btn.disabled = false; btn.textContent = 'Create Account';
  } catch {
    setMsg('Cannot reach server.');
    btn.disabled = false; btn.textContent = 'Create Account';
  }
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  window.location.href = 'index.html';
}

function setNavUser() {
  const el = document.getElementById('nav-username');
  if (!el) return;
  const u = me();
  if (u) el.textContent = '@' + u.username;
}

// NOTIFICATIONS
async function loadNotifications() {
  try {
    const res = await fetch(`${API}/notifications`, { headers: authHeaders() });
    const data = await res.json();
    if (!data.success) return;

    const unread = data.notifications.filter(n => !n.is_read).length;
    const badge = document.getElementById('notif-count');
    if (badge) {
      badge.textContent = unread;
      badge.style.display = unread > 0 ? 'inline' : 'none';
    }

    const dropdown = document.getElementById('notif-dropdown');
    if (!dropdown) return;

    dropdown.innerHTML = data.notifications.length ? `
      <div style="padding:12px 16px;font-weight:600;font-size:13px;border-bottom:1px solid var(--gray-2);display:flex;justify-content:space-between;align-items:center">
        Notifications
        <button onclick="markAllRead()" style="font-size:11px;background:none;border:none;color:var(--blue);cursor:pointer">Mark all read</button>
      </div>
      ${data.notifications.map(n => `
        <div class="notif-item ${n.is_read ? '' : 'unread'}">
          <div>${escapeHtml(n.message)}</div>
          <div class="notif-time">${timeAgo(n.created_at)}</div>
        </div>`).join('')}
    ` : '<div style="padding:24px;text-align:center;color:var(--gray-4);font-size:13px">No notifications</div>';
  } catch (err) { console.error(err); }
}

async function markAllRead() {
  await fetch(`${API}/notifications/read`, { method: 'PUT', headers: authHeaders() });
  loadNotifications();
}

function toggleNotifications() {
  const dropdown = document.getElementById('notif-dropdown');
  if (!dropdown) return;
  const isVisible = dropdown.style.display !== 'none';
  dropdown.style.display = isVisible ? 'none' : 'block';
  if (!isVisible) loadNotifications();
}

// DASHBOARD
async function loadDashboard() {
  if (!requireAuth()) return;
  setNavUser();
  loadNotifications();

  try {
    const res = await fetch(`${API}/projects`, { headers: authHeaders() });
    const data = await res.json();
    const grid = document.getElementById('projects-grid');
    if (!grid) return;

    if (!data.success || !data.projects.length) {
      grid.innerHTML = '<div class="empty-state">No projects yet. Create your first project!</div>';
      return;
    }

    const colors = ['#2563eb','#7c3aed','#db2777','#d97706','#16a34a','#0891b2'];
    grid.innerHTML = data.projects.map((p, i) => `
      <div class="project-card" onclick="window.location.href='project.html?id=${p.id}'">
        <div class="project-card-color" style="background:${colors[i % colors.length]}"></div>
        <div class="project-card-name">${escapeHtml(p.name)}</div>
        <div class="project-card-desc">${escapeHtml(p.description || 'No description')}</div>
        <div class="project-card-footer">
          <span>${p.member_count} members</span>
          <span>${p.board_count} boards</span>
          <span>by @${escapeHtml(p.owner_name)}</span>
        </div>
      </div>`).join('');
  } catch (err) {
    console.error(err);
  }
}

function showCreateProject() {
  document.getElementById('create-project-modal').style.display = 'flex';
  document.getElementById('project-name').focus();
}

function hideCreateProject() {
  document.getElementById('create-project-modal').style.display = 'none';
  document.getElementById('project-name').value = '';
  document.getElementById('project-desc').value = '';
}

async function createProject() {
  const name = document.getElementById('project-name').value.trim();
  const description = document.getElementById('project-desc').value.trim();
  if (!name) return;

  const btn = document.querySelector('#create-project-modal .btn-primary');
  btn.disabled = true; btn.textContent = 'Creating...';

  try {
    const res = await fetch(`${API}/projects`, {
      method: 'POST', headers: authHeaders(),
      body: JSON.stringify({ name, description })
    });
    const data = await res.json();
    if (data.success) {
      hideCreateProject();
      loadDashboard();
    }
  } catch (err) { console.error(err); }
  btn.disabled = false; btn.textContent = 'Create';
}

// PROJECT BOARD
let currentProject = null;
let projectMembers = [];
let socket = null;

async function loadProject() {
  if (!requireAuth()) return;
  setNavUser();
  loadNotifications();

  const id = new URLSearchParams(window.location.search).get('id');
  if (!id) { window.location.href = 'dashboard.html'; return; }

  // Setup socket
  socket = io();
  socket.emit('join-project', id);
  socket.on('task-updated', () => loadProject());
  socket.on('task-added', () => loadProject());

  try {
    const res = await fetch(`${API}/projects/${id}`, { headers: authHeaders() });
    const data = await res.json();
    if (!data.success) { window.location.href = 'dashboard.html'; return; }

    currentProject = data;
    projectMembers = data.members;

    const nameNav = document.getElementById('project-name-nav');
    if (nameNav) nameNav.textContent = data.project.name;

    renderBoard(data);
  } catch (err) { console.error(err); }
}

function renderBoard(data) {
  const container = document.getElementById('board-container');
  if (!container) return;

  container.innerHTML = data.boards.map(board => {
    const tasks = data.tasks.filter(t => t.board_id === board.id);
    return `
      <div class="board-column" id="board-${board.id}"
           ondragover="event.preventDefault()" ondrop="dropTask(event, ${board.id})">
        <div class="board-column-header">
          <span>${escapeHtml(board.name)}</span>
          <span class="board-column-count">${tasks.length}</span>
        </div>
        <div class="board-tasks" id="tasks-${board.id}">
          ${tasks.map(t => renderTaskCard(t, data.boards)).join('')}
        </div>
        <button class="add-task-btn" onclick="showTaskModal(${board.id})">+ Add Task</button>
      </div>`;
  }).join('');
}

function renderTaskCard(t, boards) {
  const isOverdue = t.due_date && new Date(t.due_date) < new Date();
  return `
  <div class="task-card" id="task-${t.id}" draggable="true"
       ondragstart="dragStart(event, ${t.id})"
       onclick="openTaskDetail(${t.id})">
    <div class="task-card-title">${escapeHtml(t.title)}</div>
    ${t.due_date ? `<div class="task-due ${isOverdue ? 'overdue' : ''}">Due: ${new Date(t.due_date).toLocaleDateString()}</div>` : ''}
    <div class="task-card-footer">
      <span class="priority-badge priority-${t.priority}">${t.priority}</span>
      ${t.assigned_username ? `<div class="task-assignee" title="${escapeHtml(t.assigned_username)}">${t.assigned_username[0].toUpperCase()}</div>` : ''}
    </div>
  </div>`;
}

// DRAG AND DROP
let draggedTaskId = null;

function dragStart(event, taskId) {
  draggedTaskId = taskId;
  event.target.classList.add('dragging');
}

async function dropTask(event, boardId) {
  event.preventDefault();
  if (!draggedTaskId) return;

  document.querySelectorAll('.task-card').forEach(c => c.classList.remove('dragging'));

  try {
    const res = await fetch(`${API}/tasks/${draggedTaskId}/move`, {
      method: 'PUT', headers: authHeaders(),
      body: JSON.stringify({ board_id: boardId })
    });
    const data = await res.json();
    if (data.success) {
      if (socket) socket.emit('task-moved', { projectId: currentProject.project.id });
      loadProject();
    }
  } catch (err) { console.error(err); }
  draggedTaskId = null;
}

// TASK MODAL
function showTaskModal(boardId) {
  document.getElementById('task-board-id').value = boardId;
  document.getElementById('task-title').value = '';
  document.getElementById('task-desc').value = '';
  document.getElementById('task-due').value = '';

  const select = document.getElementById('task-assign');
  select.innerHTML = '<option value="">Unassigned</option>' +
    projectMembers.map(m => `<option value="${m.id}">${escapeHtml(m.username)}</option>`).join('');

  document.getElementById('create-task-modal').style.display = 'flex';
  document.getElementById('task-title').focus();
}

function hideTaskModal() {
  document.getElementById('create-task-modal').style.display = 'none';
}

async function createTask() {
  const board_id = document.getElementById('task-board-id').value;
  const title = document.getElementById('task-title').value.trim();
  const description = document.getElementById('task-desc').value.trim();
  const assigned_to = document.getElementById('task-assign').value;
  const priority = document.getElementById('task-priority').value;
  const due_date = document.getElementById('task-due').value;

  if (!title) return;

  const btn = document.querySelector('#create-task-modal .btn-primary');
  btn.disabled = true; btn.textContent = 'Adding...';

  try {
    const res = await fetch(`${API}/tasks`, {
      method: 'POST', headers: authHeaders(),
      body: JSON.stringify({ board_id, title, description, assigned_to: assigned_to || null, priority, due_date })
    });
    const data = await res.json();
    if (data.success) {
      hideTaskModal();
      if (socket) socket.emit('task-created', { projectId: currentProject.project.id });
      loadProject();
    }
  } catch (err) { console.error(err); }
  btn.disabled = false; btn.textContent = 'Add Task';
}

// TASK DETAIL
async function openTaskDetail(taskId) {
  try {
    const res = await fetch(`${API}/tasks/${taskId}`, { headers: authHeaders() });
    const data = await res.json();
    if (!data.success) return;

    const t = data.task;
    const comments = data.comments;

    document.getElementById('detail-title').textContent = t.title;

    document.getElementById('task-detail-content').innerHTML = `
      <div class="task-detail-meta">
        <div class="meta-item">
          <span class="meta-label">Priority</span>
          <span class="priority-badge priority-${t.priority}">${t.priority}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Assigned To</span>
          <span class="meta-value">${t.assigned_username ? '@' + escapeHtml(t.assigned_username) : 'Unassigned'}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Due Date</span>
          <span class="meta-value">${t.due_date ? new Date(t.due_date).toLocaleDateString() : 'No due date'}</span>
        </div>
        <div class="meta-item">
          <span class="meta-label">Created By</span>
          <span class="meta-value">@${escapeHtml(t.creator_username)}</span>
        </div>
      </div>
      ${t.description ? `<div class="task-description">${escapeHtml(t.description)}</div>` : ''}
      <div style="display:flex;gap:8px;margin-bottom:16px">
        <button class="btn btn-danger" onclick="deleteTask(${t.id})">Delete Task</button>
      </div>
      <div class="comments-title">Comments (${comments.length})</div>
      <div id="task-comments">
        ${comments.map(c => `
          <div class="comment-item">
            <div class="comment-avatar">${c.username[0].toUpperCase()}</div>
            <div class="comment-body">
              <div class="comment-user">@${escapeHtml(c.username)} · ${timeAgo(c.created_at)}</div>
              <div class="comment-text">${escapeHtml(c.content)}</div>
            </div>
          </div>`).join('') || '<div style="color:var(--gray-4);font-size:13px;margin-bottom:12px">No comments yet.</div>'}
      </div>
      <div class="comment-input-row">
        <input class="input" id="comment-input" placeholder="Write a comment..."
               onkeydown="if(event.key==='Enter') submitComment(${t.id})" />
        <button class="btn btn-primary" onclick="submitComment(${t.id})">Post</button>
      </div>`;

    document.getElementById('task-detail-modal').style.display = 'flex';
  } catch (err) { console.error(err); }
}

function hideTaskDetail() {
  document.getElementById('task-detail-modal').style.display = 'none';
}

async function submitComment(taskId) {
  const input = document.getElementById('comment-input');
  const content = input.value.trim();
  if (!content) return;

  try {
    const res = await fetch(`${API}/comments/${taskId}`, {
      method: 'POST', headers: authHeaders(),
      body: JSON.stringify({ content })
    });
    const data = await res.json();
    if (data.success) { input.value = ''; openTaskDetail(taskId); }
  } catch (err) { console.error(err); }
}

async function deleteTask(taskId) {
  if (!confirm('Delete this task?')) return;
  try {
    const res = await fetch(`${API}/tasks/${taskId}`, { method: 'DELETE', headers: authHeaders() });
    const data = await res.json();
    if (data.success) { hideTaskDetail(); loadProject(); }
  } catch (err) { console.error(err); }
}

// INVITE MEMBER
function showInviteMember() {
  document.getElementById('invite-modal').style.display = 'flex';
  document.getElementById('invite-username').focus();
}

function hideInviteMember() {
  document.getElementById('invite-modal').style.display = 'none';
  document.getElementById('invite-username').value = '';
  document.getElementById('invite-msg').textContent = '';
}

async function inviteMember() {
  const username = document.getElementById('invite-username').value.trim();
  if (!username) return;
  const id = new URLSearchParams(window.location.search).get('id');

  try {
    const res = await fetch(`${API}/projects/${id}/members`, {
      method: 'POST', headers: authHeaders(),
      body: JSON.stringify({ username })
    });
    const data = await res.json();
    const msg = document.getElementById('invite-msg');
    if (data.success) {
      msg.style.color = 'var(--green)';
      msg.textContent = 'Member added successfully!';
      loadProject();
    } else {
      msg.style.color = 'var(--red)';
      msg.textContent = data.message || 'Failed to add member.';
    }
  } catch (err) { console.error(err); }
}

// INIT
(function init() {
  const page = window.location.pathname.split('/').pop() || 'index.html';

  if (page === 'index.html' || page === '') {
    if (token()) { window.location.href = 'dashboard.html'; return; }
    return;
  }

  if (page === 'dashboard.html') loadDashboard();
  if (page === 'project.html') loadProject();
})();