/**
 * Main application logic for the university-themed Student Support Agent.
 */
const API_BASE = '/api'; // Fixed CORS/connection issue by using relative paths

/* ═══════════════════════════════
   LOGIN LOGIC
═══════════════════════════════ */
const roles = {
  student: { label: 'Roll Number', placeholder: 'e.g. 231FA18001', icon: '🎓' },
  admin:   { label: 'Admin ID',    placeholder: 'e.g. ADMIN-001',  icon: '🔑' }
};

function setRole(el, role) {
  document.querySelectorAll('.rtab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  const r = roles[role];
  const idLabel = document.getElementById('idLabel');
  if(idLabel) idLabel.innerHTML = r.label + ' <span class="req">*</span>';
  const idInput = document.getElementById('idInput');
  if(idInput) idInput.placeholder = r.placeholder;
  const idIcon = document.getElementById('idIcon');
  if(idIcon) idIcon.textContent = r.icon;
}

let pwVis = false;
function togglePw() {
  pwVis = !pwVis;
  const pwInput = document.getElementById('pwInput');
  if(pwInput) pwInput.type = pwVis ? 'text' : 'password';
  const pwToggle = document.getElementById('pwToggle');
  if(pwToggle) pwToggle.textContent = pwVis ? '🙈' : '👁';
}

async function handleLogin() {
  const idInput = document.getElementById('idInput');
  const pwInput = document.getElementById('pwInput');
  if(!idInput || !pwInput) return;
  
  const id = idInput.value.trim().toUpperCase();
  const pw = pwInput.value.trim();
  const btn = document.getElementById('loginBtn');
  const txt = document.getElementById('btnText');
  const errEl = document.getElementById('login-error');

  if (!id || !pw) {
    if (errEl) errEl.textContent = 'Please enter your registration number and password.';
    return;
  }

  btn.classList.add('loading');
  txt.innerHTML = '<div class="spinner"></div>&nbsp; Signing in…';
  if (errEl) errEl.textContent = '';

  try {
    const res = await fetch(`${API_BASE}/login`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ roll_number: id, password: pw })
    });
    const data = await res.json();
    btn.classList.remove('loading');
    txt.textContent = 'Sign In →';

    if (data.success) {
      launchApp(id);
    } else {
      if (errEl) errEl.textContent = data.message || 'Login failed. Check your credentials.';
    }
  } catch (e) {
    btn.classList.remove('loading');
    txt.textContent = 'Sign In →';
    if (errEl) errEl.textContent = '⚠️ Cannot connect to server. Ensure backend is running.';
  }
}

function launchApp(roll) {
  document.getElementById('login-page').style.display = 'none';
  document.getElementById('app-page').style.display = 'block';
  // Seed sidebar temporarily with roll; real profile loads in App.init()
  const avatar = document.getElementById('sb-avatar');
  if(avatar) avatar.textContent = roll.charAt(0).toUpperCase();
  const name = document.getElementById('sb-name');
  if(name) name.textContent = roll;
  const dept = document.getElementById('sb-dept');
  if(dept) dept.textContent = 'AI & ML — AY 2025-26';
  App.init();
}

async function handleLogout() {
  try { await fetch(`${API_BASE}/logout`, { method: 'POST', credentials: 'same-origin' }); } catch(e) {}
  App.student = null;
  App.initialized = false;
  document.getElementById('app-page').style.display = 'none';
  document.getElementById('login-page').style.display = 'flex';
  const idInput = document.getElementById('idInput');
  if(idInput) idInput.value = '';
  const pwInput = document.getElementById('pwInput');
  if(pwInput) pwInput.value = '';
  const errEl = document.getElementById('login-error');
  if (errEl) errEl.textContent = '';
}

/* ═══════════════════════════════
   THEME CONTROLLER
═══════════════════════════════ */
const Theme = {
  init() {
    const saved = localStorage.getItem('theme') || 'dark';
    this.set(saved);
  },
  toggle() {
    const isLight = document.body.classList.contains('light-theme');
    this.set(isLight ? 'dark' : 'light');
  },
  set(theme) {
    const btn = document.getElementById('theme-toggle');
    if (theme === 'light') {
      document.body.classList.add('light-theme');
      if(btn) btn.textContent = '🌙';
    } else {
      document.body.classList.remove('light-theme');
      if(btn) btn.textContent = '☀️';
    }
    localStorage.setItem('theme', theme);
    if (window.calendar) window.calendar.render();
  }
};

/* ═══════════════════════════════
   APP — core
═══════════════════════════════ */
const App = {
  currentView: 'chat',
  student: null,
  initialized: false,

  init() {
    if (this.initialized) return;
    Theme.init();
    this.initialized = true;
    this.bindNavigation();
    this.bindQuickLinks();
    this.bindMobileMenu();
    this.loadStudentProfile();
    Chat.init();
    if(typeof VoiceAssistant !== 'undefined') VoiceAssistant.init();
    TimetableView.init();
    CalendarView.init();
    Notifications.init();
    CoursesView.init();
  },

  bindNavigation() {
    document.querySelectorAll('.nav-item[data-view]').forEach(btn => {
      btn.addEventListener('click', () => this.switchView(btn.dataset.view));
    });
  },

  switchView(view) {
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    const navBtn = document.querySelector(`.nav-item[data-view="${view}"]`);
    const viewEl = document.getElementById(`view-${view}`);
    if (navBtn) navBtn.classList.add('active');
    if (viewEl) viewEl.classList.add('active');
    this.currentView = view;
    if (view === 'calendar') CalendarView.render();
    if (view === 'notifications') Notifications.load();
    if (view === 'profile') this.renderProfile();
    document.getElementById('sidebar').classList.remove('open');
  },

  bindQuickLinks() {
    document.querySelectorAll('.quick-link').forEach(btn => {
      btn.addEventListener('click', () => {
        this.switchView('chat');
        Chat.sendMessage(btn.dataset.query);
      });
    });
  },

  bindMobileMenu() {
    const btn = document.getElementById('mobile-menu-btn');
    const sidebar = document.getElementById('sidebar');
    if (btn) btn.addEventListener('click', () => sidebar.classList.toggle('open'));
  },

  async loadStudentProfile() {
    try {
      const res = await fetch(`${API_BASE}/student/profile`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Not authenticated');
      this.student = await res.json();
      this.updateMiniCard();
    } catch (e) {
      this.student = null;
    }
  },

  updateMiniCard() {
    if (!this.student) return;
    const sbName = document.getElementById('sb-name');
    if(sbName) sbName.textContent = this.student.name;
    const sbDept = document.getElementById('sb-dept');
    if(sbDept) sbDept.textContent = this.student.department;
    const sbAvatar = document.getElementById('sb-avatar');
    if(sbAvatar) sbAvatar.textContent = this.student.name.charAt(0).toUpperCase();
  },

  renderProfile() {
    const s = this.student;
    if (!s) return;
    const profileContent = document.getElementById('profile-content');
    if(!profileContent) return;
    profileContent.innerHTML = `
      <div class="profile-card">
        <div class="profile-header">
          <div class="profile-avatar">${s.name.charAt(0)}</div>
          <div>
            <div class="profile-name">${s.name}</div>
            <div class="profile-role">${s.department} — Semester ${s.semester}</div>
          </div>
        </div>
        <div class="profile-grid">
          <div class="profile-field highlight"><div class="profile-field-label">📋 Registration Number</div><div class="profile-field-value" style="font-size:1.1em;letter-spacing:.5px">${s.roll_number}</div></div>
          <div class="profile-field"><div class="profile-field-label">🔑 Username</div><div class="profile-field-value">${s.roll_number}</div></div>
          <div class="profile-field"><div class="profile-field-label">✉️ Email</div><div class="profile-field-value">${s.email}</div></div>
          <div class="profile-field"><div class="profile-field-label">🏫 Section</div><div class="profile-field-value">Section ${s.section}</div></div>
          <div class="profile-field"><div class="profile-field-label">📊 CGPA</div><div class="profile-field-value">${s.cgpa || '—'}</div></div>
          <div class="profile-field"><div class="profile-field-label">📅 Attendance</div><div class="profile-field-value">${s.attendance_percentage || '—'}%</div></div>
          <div class="profile-field"><div class="profile-field-label">🎓 Year</div><div class="profile-field-value">Year ${s.year}</div></div>
          <div class="profile-field"><div class="profile-field-label">📖 Semester</div><div class="profile-field-value">${s.semester}</div></div>
        </div>
        <div class="profile-courses">
          <h3>Enrolled Courses</h3>
          <div class="course-tags">${(s.enrolled_courses||[]).map(c=>`<span class="course-tag">${c}</span>`).join('') || '<span style="color:var(--text-tertiary);font-size:12px;">No courses listed</span>'}</div>
        </div>
        <div class="profile-courses">
          <h3>Registered Electives</h3>
          <div class="course-tags">${(s.registered_electives||[]).map(c=>`<span class="course-tag">${c}</span>`).join('') || '<span style="color:var(--text-tertiary);font-size:12px;">No electives registered</span>'}</div>
        </div>
        <div class="profile-password-change" style="margin-top:20px;padding:16px;border:1px solid var(--border-subtle);border-radius:10px;">
          <h3 style="margin-bottom:12px;">🔒 Change Password</h3>
          <input id="old-password" type="password" class="form-input" placeholder="Current password (default: your reg. number)" style="margin-bottom:8px;display:block;width:100%;padding:8px 12px;border:1px solid var(--border-subtle);border-radius:6px;">
          <input id="new-password" type="password" class="form-input" placeholder="New password (min. 4 characters)" style="margin-bottom:8px;display:block;width:100%;padding:8px 12px;border:1px solid var(--border-subtle);border-radius:6px;">
          <button id="btn-change-password" class="action-btn" style="margin-right:8px;">Change Password</button>
          <div id="change-password-error" style="color:#e53e3e;font-size:13px;margin-top:6px;"></div>
          <div id="change-password-success" style="color:#38a169;font-size:13px;margin-top:6px;"></div>
        </div>
        <div class="profile-actions" style="margin-top:16px;">
          <button id="btn-logout" class="action-btn" style="background:#e53e3e;color:#fff;">↩ Sign Out</button>
        </div>
      </div>`;
    
    const logoutBtn = document.getElementById('btn-logout');
    if(logoutBtn) logoutBtn.addEventListener('click', () => handleLogout());
    const changeBtn = document.getElementById('btn-change-password');
    if(changeBtn) changeBtn.addEventListener('click', () => this.changePassword());
  },

  async changePassword() {
    const oldPw = document.getElementById('old-password').value.trim();
    const newPw = document.getElementById('new-password').value.trim();
    const errEl = document.getElementById('change-password-error');
    const okEl  = document.getElementById('change-password-success');
    errEl.textContent = ''; okEl.textContent = '';
    try {
      const res = await fetch(`${API_BASE}/change-password`, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ old_password: oldPw, new_password: newPw })
      });
      const data = await res.json();
      if (data.success) {
        okEl.textContent = '✅ ' + data.message;
        document.getElementById('old-password').value = '';
        document.getElementById('new-password').value = '';
      } else {
        errEl.textContent = '❌ ' + (data.message || 'Failed to change password.');
      }
    } catch(e) {
      errEl.textContent = '❌ Server error. Please try again.';
    }
  },

  async apiPost(endpoint, data) {
    const res = await fetch(`${API_BASE}${endpoint}`,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    return res.json();
  },
  async apiGet(endpoint) {
    const res = await fetch(`${API_BASE}${endpoint}`, { credentials: 'same-origin' });
    return res.json();
  }
};

/* ═══════════════════════════════
   CHAT
═══════════════════════════════ */
const Chat = {
  messagesEl:null, inputEl:null, suggestionsEl:null, welcomeEl:null, activeTaskId:null,
  init() {
    this.messagesEl   = document.getElementById('chat-messages');
    this.inputEl      = document.getElementById('chat-input');
    this.suggestionsEl= document.getElementById('suggestion-chips');
    this.welcomeEl    = document.getElementById('welcome-message');
    
    const sendBtn = document.getElementById('send-btn');
    if(sendBtn) sendBtn.addEventListener('click', () => this.handleSend());
    
    if(this.inputEl) {
      this.inputEl.addEventListener('keydown', e => { if(e.key==='Enter') this.handleSend(); });
    }
    
    const clearBtn = document.getElementById('btn-clear-chat');
    if(clearBtn) clearBtn.addEventListener('click', () => this.clearChat());
    
    document.querySelectorAll('.persistent-chip').forEach(chip => {
      chip.addEventListener('click', () => this.sendMessage(chip.dataset.query));
    });
  },
  handleSend(isVoice = false) {
    const msg = this.inputEl.value.trim();
    if(!msg) return;
    this.inputEl.value = '';
    this.sendMessage(msg, isVoice);
  },
  async sendMessage(message, isVoice = false) {
    if(this.welcomeEl) this.welcomeEl.style.display = 'none';
    this.addMessage(message, 'user');
    this.showTyping();
    try {
      let data;
      if(this.activeTaskId) {
        data = await App.apiPost('/chat/continue',{task_id:this.activeTaskId,message});
        if(data.status==='completed') this.activeTaskId = null;
      } else {
        data = await App.apiPost('/chat',{message});
        if(data.task_id) this.activeTaskId = data.task_id;
      }
      this.removeTyping();
      this.addBotResponse(data, isVoice);
    } catch(e) {
      this.removeTyping();
      this.addMessage('❌ Could not reach the server. Make sure the Python backend is running on port 5000.','bot');
    }
  },
  addMessage(text, sender) {
    const div = document.createElement('div');
    div.className = `message ${sender}`;
    const avatar = sender==='bot' ? '🎓' : (App.student ? App.student.name.charAt(0) : '👤');
    div.innerHTML = `<div class="message-avatar">${avatar}</div><div class="message-content">${this.formatText(text)}</div>`;
    this.messagesEl.appendChild(div);
    this.scrollToBottom();
  },
  addBotResponse(data, isVoice = false) {
    const div = document.createElement('div');
    div.className = 'message bot';
    let html = `<div class="message-avatar">🎓</div><div class="message-content">`;
    html += this.formatText(data.text||'');
    if(data.cards&&data.cards.length>0){
      html+='<div class="cards-container">';
      data.cards.forEach(c=>{ html+=this.renderCard(c); });
      html+='</div>';
    }
    if(data.task){
      html+=`<div class="task-progress"><div class="progress-bar-bg"><div class="progress-bar-fill" style="width:${data.task.progress_percent}%"></div></div><div class="progress-label">Step ${data.task.current_step}/${data.task.total_steps} — ${data.task.description}</div></div>`;
    }
    html+='</div>';
    div.innerHTML=html;
    this.messagesEl.appendChild(div);
    if(data.suggestions&&data.suggestions.length>0) this.showSuggestions(data.suggestions);
    this.scrollToBottom();
    
    if (data.text && typeof VoiceAssistant !== 'undefined' && VoiceAssistant.autoSpeak && isVoice) {
      VoiceAssistant.speak(data.text);
    }
  },
  renderCard(c) {
    switch(c.type){
      case 'exam': {
        const s=(c.syllabus||[]).length?`<div class="data-card-footer">${c.syllabus.map(s=>`<span class="card-tag">${s}</span>`).join('')}</div>`:'';
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">📝 ${c.title}</span><span class="data-card-badge badge-exam">${c.exam_type}</span></div><div class="data-card-body"><p>📅 ${c.date} &nbsp;|&nbsp; ⏰ ${c.time}</p><p>📍 ${c.venue} &nbsp;|&nbsp; 🏷️ ${c.code}</p></div>${s}</div>`;
      }
      case 'policy':
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">📋 ${c.title}</span><span class="data-card-badge badge-policy">${c.category}</span></div><div class="data-card-body"><p>${c.summary}</p>${(c.details||[]).slice(0,3).map(d=>`<p>• ${d}</p>`).join('')}</div></div>`;
      case 'elective': {
        const st=c.can_register?'badge-elective':'badge-urgent';
        const sv=c.can_register?`${c.available} seats`:'Full';
        const btn=c.can_register?`<button class="card-btn" onclick="Chat.sendMessage('Register for ${c.code}')">Register</button>`:`<button class="card-btn full">Full</button>`;
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">📚 ${c.title} (${c.code})</span><span class="data-card-badge ${st}">${sv}</span></div><div class="data-card-body"><p>👨‍🏫 ${c.instructor} &nbsp;|&nbsp; 💳 ${c.credits} credits</p><p>📅 ${c.schedule}</p><p>${c.description}</p></div><div class="data-card-footer">${(c.prerequisites||[]).map(p=>`<span class="card-tag">Pre: ${p}</span>`).join('')}${btn}</div></div>`;
      }
      case 'deadline': {
        const uc=c.urgency==='urgent'?'badge-urgent':(c.urgency==='soon'?'badge-deadline':'badge-policy');
        const dt=c.days_remaining===0?'Today!':(c.days_remaining===1?'Tomorrow':`${c.days_remaining} days left`);
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">⏰ ${c.title}</span><span class="data-card-badge ${uc}">${dt}</span></div><div class="data-card-body"><p>📅 ${c.date} &nbsp;|&nbsp; 🏷️ ${c.category}</p><p>${c.description}</p></div></div>`;
      }
      case 'calendar': {
        const ds=c.end_date?`${c.date} → ${c.end_date}`:c.date;
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">${c.title}</span><span class="data-card-badge" style="background:${c.color}22;color:${c.color}">${c.event_type}</span></div><div class="data-card-body"><p>📅 ${ds}</p><p>${c.description}</p></div></div>`;
      }
      case 'notification': {
        const uc=c.urgency==='urgent'?'badge-urgent':(c.urgency==='warning'?'badge-deadline':'badge-policy');
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">${c.icon||'🔔'} ${c.title}</span><span class="data-card-badge ${uc}">${c.urgency}</span></div><div class="data-card-body"><p>${c.message}</p></div></div>`;
      }
      case 'registration_success':
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">✅ ${c.title}</span><span class="data-card-badge badge-elective">Registered</span></div><div class="data-card-body"><p>📅 ${c.schedule}</p><p>👨‍🏫 ${c.instructor}</p><p>💳 ${c.credits} credits</p></div></div>`;
      case 'registration_failed':
        return `<div class="data-card"><div class="data-card-header"><span class="data-card-title">❌ ${c.title}</span><span class="data-card-badge badge-urgent">Full</span></div><div class="data-card-body"><p>${c.reason}</p></div></div>`;
      default:
        return `<div class="data-card"><div class="data-card-body"><p>${JSON.stringify(c)}</p></div></div>`;
    }
  },
  showSuggestions(s) {
    this.suggestionsEl.style.display='flex';
    this.suggestionsEl.innerHTML=s.map(s=>`<button class="suggestion-chip" onclick="Chat.sendMessage('${s.replace(/'/g,"\\'")}')">${s}</button>`).join('');
  },
  showTyping() {
    const d=document.createElement('div');
    d.className='message bot typing-msg';
    d.innerHTML=`<div class="message-avatar">🎓</div><div class="message-content"><div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div></div>`;
    this.messagesEl.appendChild(d);
    this.scrollToBottom();
  },
  removeTyping() { const t=this.messagesEl.querySelector('.typing-msg'); if(t) t.remove(); },
  formatText(t) { return t.replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>').replace(/_(.*?)_/g,'<em>$1</em>').replace(/\n/g,'<br>'); },
  clearChat() {
    this.messagesEl.innerHTML='';
    if(this.welcomeEl){ this.messagesEl.appendChild(this.welcomeEl); this.welcomeEl.style.display='flex'; }
    this.suggestionsEl.style.display='none';
    this.activeTaskId=null;
  },
  scrollToBottom() { setTimeout(()=>{ this.messagesEl.scrollTop=this.messagesEl.scrollHeight; },50); }
};

/* ═══════════════════════════════
   CALENDAR
═══════════════════════════════ */
const CalendarView = {
  calendar:null, currentFilter:'all',
  init() {
    document.querySelectorAll('.filter-btn').forEach(btn=>{
      btn.addEventListener('click',()=>{
        document.querySelectorAll('.filter-btn').forEach(b=>b.classList.remove('active'));
        btn.classList.add('active');
        this.currentFilter=btn.dataset.filter;
        this.render();
      });
    });
  },
  async render() {
    const c=document.getElementById('calendar-container');
    c.innerHTML='';
    try {
      const fp=this.currentFilter!=='all'?`?type=${this.currentFilter}`:'';
      const events=await App.apiGet(`/calendar${fp}`);
      this.calendar=new FullCalendar.Calendar(c,{
        initialView:'dayGridMonth',
        headerToolbar:{left:'prev,next today',center:'title',right:'dayGridMonth,listMonth'},
        events,
        eventClick:(info)=>this.showEventDetail(info.event),
        height:'100%',dayMaxEvents:3,nowIndicator:true
      });
      this.calendar.render();
    } catch(e) {
      c.innerHTML='<div class="notif-empty"><div class="notif-empty-icon">📅</div><p>Connect the backend to see the calendar.</p></div>';
    }
  },
  showEventDetail(event) {
    const props=event.extendedProps||{};
    const titleEl = document.getElementById('modal-title');
    if(titleEl) titleEl.textContent=event.title;
    const bodyEl = document.getElementById('modal-body');
    if(bodyEl) bodyEl.innerHTML=`<p><strong>📅 Date:</strong> ${event.startStr}${event.endStr?' → '+event.endStr:''}</p><p><strong>🏷️ Type:</strong> ${props.type||'N/A'}</p><p><strong>📝 Description:</strong> ${props.description||'No description.'}</p>`;
    document.getElementById('modal-overlay').classList.add('active');
    document.getElementById('modal-close').onclick=()=>document.getElementById('modal-overlay').classList.remove('active');
    document.getElementById('modal-overlay').onclick=e=>{if(e.target===document.getElementById('modal-overlay'))document.getElementById('modal-overlay').classList.remove('active');};
  }
};

/* ═══════════════════════════════
   NOTIFICATIONS
═══════════════════════════════ */
const Notifications = {
  pollInterval:null,
  init() { this.updateBadge(); this.pollInterval=setInterval(()=>this.updateBadge(),30000); },
  async updateBadge() {
    try {
      const data=await App.apiGet('/notifications');
      const b=document.getElementById('notif-badge');
      if(data.count>0){ b.style.display='inline-block'; b.textContent=data.count; } else b.style.display='none';
    } catch(e){}
  },
  async load() {
    const list=document.getElementById('notifications-list');
    const countEl=document.getElementById('notif-count');
    try {
      const data=await App.apiGet('/notifications');
      countEl.textContent=`${data.count} notification(s)`;
      if(!data.notifications.length){ list.innerHTML='<div class="notif-empty"><div class="notif-empty-icon">✅</div><p>No notifications! You\'re all caught up.</p></div>'; return; }
      list.innerHTML=data.notifications.map(n=>`
        <div class="notif-item ${n.urgency}" id="notif-${n.id}">
          <div class="notif-icon">${n.icon||'🔔'}</div>
          <div class="notif-body">
            <div class="notif-title">${n.title}</div>
            <div class="notif-message">${n.message}</div>
            <div class="notif-meta"><span>📅 ${n.date}</span><span>🏷️ ${n.category}</span><span>${n.days_remaining} day(s) remaining</span></div>
          </div>
          <button class="notif-dismiss" onclick="Notifications.dismiss('${n.id}')">&times;</button>
        </div>`).join('');
    } catch(e){ list.innerHTML='<div class="notif-empty"><div class="notif-empty-icon">⚠️</div><p>Connect the backend to see notifications.</p></div>'; }
  },
  async dismiss(id) {
    try {
      await App.apiPost('/notifications/dismiss',{id});
      const el=document.getElementById(`notif-${id}`);
      if(el){ el.style.opacity='0';el.style.transform='translateX(100px)';el.style.transition='all .3s ease';setTimeout(()=>{el.remove();this.updateBadge();},300); }
    } catch(e){}
  }
};

/* ═══════════════════════════════
   COURSES VIEW
═══════════════════════════════ */
const CoursesView = {
  courses: [
    { code: "22CS301", title: "Introduction to Artificial Intelligence", credits: 3, ltp: "2-2-0", syllabus: "<b>MODULE-1</b><br><br><b>INTELLIGENT SYSTEMS:</b> Introduction, what is AI, Examples of AI systems, Brief history of AI Agent, Agents and environments, Structure of agents, the concept of rationality, the nature of environments, Types of agents, problem solving approaches to typical AI problem.<br><br><b>PROBLEM SOLVING:</b> State Space Problem; Searching: Uniform search, Informed Search: Solving problems by searching: Heuristic functions, Hill climbing, Best First Search, A* algorithm, AO* algorithm, Searching game trees: Min Max Search, Alpha Beta pruning.<br><br><b>MODULE-2</b><br><br><b>KNOWLEDGE REPRESENTATION AND PLANNING:</b> Propositional logic: Inference in propositional logic, Resolution, Forward chaining, Backward chaining, First order logic: Reasoning patterns in First order logic, Resolution, Forward chaining, Backward chaining, The planning problem: Planning with state space search, Partial order planning, Planning graphs.<br><br><b>LEARNING:</b> Forms of learning: Supervised Learning, Unsupervised learning, Reinforcement learning, Learning Decision Trees, Ensemble Learning, Expert system." },
    { code: "22CS302", title: "Compiler Design", credits: 3, ltp: "2-2-0", syllabus: "<b>MODULE-1</b><br><br><b>INTRODUCTION:</b> The evolution of programming languages and basic language processing system; The structure of a compiler; Bootstrapping; Lexical analyser and its Role; Input buffering; Specifications and recognition of tokens; LEX.<br><br><b>SYNTAX ANALYSIS:</b> The role of the parser; Context-free grammars; Types of parsers with examples, YACC.<br><br><b>Semantic Analysis:</b> Type checking; Syntax directed definition (SDD) and translation schemes (TS); Application of SDD and TS; Translation of expressions and control flow statements.<br><br><b>MODULE-2</b><br><br><b>INTERMEDIATE REPRESENTATIONS:</b> Three address code; Syntax tree; DAG. Run-Time Environment: Storage organization; Stack allocation - Activation Trees, Activation Records.<br><br><b>OPTIMIZATION AND CODE GENERATION:</b> The principal sources of optimization; Basic blocks and flow graphs; Local optimization; Global optimization and loop optimization. Code Generation: Issues in the design of code generator; Code-generation algorithm – register allocation and assignment and peephole optimization." },
    { code: "22CS303", title: "Web Technologies", credits: 3, ltp: "2-0-2", syllabus: "<b>MODULE - 1</b><br><br><b>INTRODUCTION:</b> HTML: Creating structured documents, Links and navigation, Tables, Forms, and Frames. HTML 5: Introduction to HTML5, The HTML5 Canvas, HTML5 audio and Video; CSS: Cascading Style Sheets, CSS Properties.<br>Java Script: Learning Java Script- how to add scripts to your page, DOM, variables, operators, functions, conditional statements, Looping, Events, Built-in objects, form and regular expression validation.<br><br><b>JDBC AND JSP:</b> JDBC: What is JDBC, system requirements, types of JDBC Drivers, creating database tables, connecting to a database, executing SQL statements, processing result sets, and making changes to a result set.<br>JSP: JSP Processing, Generating Dynamic Content using Scripting Elements, Implicit JSP Objects, Sharing Data between JSP pages, JSP application design with JDBC.<br><br><b>MODULE-2</b><br><br><b>PHP:</b> Introduction to PHP, Expressions, and control flow in PHP, functions and objects, Arrays, Accessing MySQL using PHP, Form Handling, Cookies, Sessions, and Authentication.<br><br><b>ANGULAR JS AND NODE JS:</b> Angular JS: Introduction, Expressions, Modules, Directives, Controllers, Filters, Events, Forms, Form Validation.<br>Node JS: Introduction, Setup Dev Environment, Modules, Node Package Manager, Creating Web server, File System, Events, Express.js, Accessing MySQL from Node.js." },
    { code: "22CS306", title: "Data Mining Techniques", credits: 3, ltp: "2-0-2", syllabus: "<b>MODULE-1</b><br><br><b>INTRODUCTION:</b> What is Data Mining? Why data mining?; What kinds of data can be mined?;What kinds of patterns can be mined?; Which technologies are used?; What kinds of applications are targeted? Major issues in data mining; Data objects and attribute types; Basic statistical descriptions of data, Data matrix versus dissimilarity matrix.<br><b>Data Pre-processing:</b> Overview - data quality, major tasks in data preprocessing; Data cleaning - missing values, noisy data; Data Integration - entity identification problem, redundancy and correlation analysis tuple duplication; Data value conflict detection and resolution; Data reduction - PCA, attribute subset selection, regression and log linear models; Histogram; Data transformation - data transformation by normalization; Discretization by binning;<br><br><b>ASSOCIATION ANALYSIS:</b> Market basket analysis; Frequent Item sets; Closed item sets and association rules; Frequent Item set Mining Methods-apriori algorithm, generating association rules, improving apriori, FP growth method, vertical format method; Which patterns are interesting? Pattern evaluation method; Pattern Mining in multilevel multidimensional space, Pattern Mining in Multilevel, Multidimensional Space.<br><br><b>MODULE-2</b><br><br><b>CLASSIFICATION:</b> What is classification?, General approach to classification, Decision tree induction - attribute selection measures; Tree pruning; Bayes Classification methods - Bayes theorem; Naïve Bayesian classification; Classification by back propagation - a multilayer feed forward neural network; Defining a network topology; Back propagation; K nearest neighbor classifier; Support vector machine, Linearly separable and inseparable cases, Model evaluation and selection; Techniques to improve classification accuracy.<br><br><b>CLUSTER ANALYSIS:</b> Partition methods - K means and K medoid; Hierarchical methods; Agglomerative and divisive method; Density based methods - DBSCAN; Optics; Grid based methods-STING; Cluster evaluation methods; Clustering high dimensional data; Problems, Challenges and major methodologies." },
    { code: "22CS307", title: "Software Engineering", credits: 3, ltp: "2-0-2", syllabus: "<b>MODULE - 1</b><br><br><b>INTRODUCTION:</b> Introduction to Software Engineering: Introduction to Software and Software engineering, Software characteristics, Software project, Software myths, Project Planning, Scheduling and Management.<br><b>Generic View of Process:</b> Software Engineering - A layered technology, A process framework, Software Development Life Cycle (SDLC), The Capability Maturity Model Integration (CMMI).<br><b>Process Models:</b> Conventional Model, Agile process models - Unified process model, Extreme Programming, Scrum.<br><br><b>REQUIREMENTS ENGINEERING:</b> Requirements Engineering: Functional and Non-functional requirements, User requirements, System requirements, Requirement engineering tasks, formal requirements specification and verification, Feasibility Study.<br><b>Building the Analysis Model:</b> Data modeling - Data objects, Attributes, Relationships, Cardinality and modality. Class based modeling - Identify analysis classes, specify attributes and Define operations.<br><b>Design Engineering:</b> Design model, Design concepts. Creating an Architectural Design-Architectural styles and patterns.<br><b>Performing User Interface Design:</b> Golden rules; User interface analysis and design.<br><br><b>MODULE - 2</b><br><br><b>TESTING:</b> Testing Strategies: A strategic approach to software testing, Unit testing, Integration testing, Validation testing, System testing, Testing Tactics: Black-Box and White-Box testing techniques, Art of debugging.<br><b>Product Metrics:</b> Metrics for analysis model; Metrics for design model, Metrics for source code; Metrics for testing; Metrics for maintenance.<br><br><b>RISK AND QUALITY MANAGEMENT:</b> Risk Management: Software risks, Risk identification; Risk projection; Risk refinement, Reactive vs Proactive risk strategies, RMMM.<br><b>Quality Management:</b> Quality concepts, Formal technical reviews, Statistical Software Quality Assurance.<br><b>Computer-Aided Software Engineering (CASE):</b> Use of appropriate CASE tools- Requirement engineering tools, Project planning tools, Testing tools." }
  ],
  
  init() { this.render(); },
  
  render() {
    const grid = document.getElementById('course-grid');
    if (!grid) return;
    
    grid.innerHTML = this.courses.map((course, index) => `
      <div class="course-card" onclick="CoursesView.showSyllabus(${index})">
        <div class="course-code">${course.code}</div>
        <div class="course-title">${course.title}</div>
        <div class="course-meta">
          <span>🎯 ${course.credits} Credits</span>
          <span>⏱️ ${course.ltp} (L-T-P)</span>
        </div>
      </div>
    `).join('');
  },
  
  showSyllabus(index) {
    const course = this.courses[index];
    const titleEl = document.getElementById('modal-title');
    if(titleEl) titleEl.textContent = `${course.code} - ${course.title}`;
    const bodyEl = document.getElementById('modal-body');
    if(bodyEl) bodyEl.innerHTML = `
      <div style="font-size:14px;color:var(--text-primary);margin-bottom:16px;">
        <strong>Credits:</strong> ${course.credits} &nbsp;|&nbsp; <strong>L-T-P:</strong> ${course.ltp}
      </div>
      <div style="line-height:1.6;font-size:13px;color:var(--text-secondary);">
        ${course.syllabus}
      </div>
    `;
    document.getElementById('modal-overlay').classList.add('active');
    document.getElementById('modal-close').onclick = () => document.getElementById('modal-overlay').classList.remove('active');
    document.getElementById('modal-overlay').onclick = e => {
      if(e.target === document.getElementById('modal-overlay')) document.getElementById('modal-overlay').classList.remove('active');
    };
  }
};

/* ═══════════════════════════════
   VOICE ASSISTANT (Speech-to-Text & Text-to-Speech)
═══════════════════════════════ */
const VoiceAssistant = {
  recognition: null,
  isListening: false,
  autoSpeak: true,

  init() {
    // Check if browser supports speech recognition
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      if (!window.isSecureContext && window.location.hostname !== "localhost" && window.location.hostname !== "127.0.0.1") {
        console.warn("Speech Recognition requires a secure context (HTTPS) or localhost. Voice feature might be blocked.");
      }
      this.recognition = new SpeechRecognition();
      this.recognition.continuous = false;
      this.recognition.interimResults = false;
      // Use browser default language if en-IN causes issues or limit to English
      this.recognition.lang = 'en-US'; 

      this.recognition.onstart = () => {
        this.isListening = true;
        const chatMic = document.getElementById('chat-mic');
        if (chatMic) chatMic.classList.add('listening');
        const input = document.getElementById('chat-input');
        if (input) input.placeholder = "Listening...";
      };

      this.recognition.onresult = (event) => {
        if(event.results.length > 0) {
           const transcript = event.results[0][0].transcript;
           const input = document.getElementById('chat-input');
           if (input) {
             input.value = transcript;
             Chat.handleSend(true); 
           }
        }
      };

      this.recognition.onerror = (event) => {
        console.error('Speech recognition error', event.error);
        if (event.error === 'not-allowed') {
          alert('Microphone access was denied. Please check your browser settings or ensure you are using http://localhost:5000.');
        } else if (event.error === 'no-speech') {
          // Instead of alert, softly prompt in the chat input
          const input = document.getElementById('chat-input');
          if(input) input.placeholder = "Didn't hear anything. Try again...";
          setTimeout(() => { if(input) input.placeholder = "Ask me anything about your academics..."; }, 3000);
        } else {
          console.warn('Speech recognition error: ' + event.error);
        }
        this.stopListening();
      };

      this.recognition.onend = () => {
        this.stopListening();
      };

      const micBtn = document.getElementById('chat-mic');
      if (micBtn) {
        micBtn.addEventListener('click', () => {
          if (this.isListening) {
            this.recognition.stop();
          } else {
            if(window.speechSynthesis) window.speechSynthesis.cancel();
            try {
               this.recognition.start();
            } catch(e) {
               console.error("Failed to start speech recognition:", e);
               alert("Unable to start the microphone. Make sure you are using Chrome/Edge on http://localhost:5000.");
            }
          }
        });
      }
    } else {
      console.warn("Speech Recognition API not supported in this browser.");
      if (document.getElementById('chat-mic')) document.getElementById('chat-mic').style.display = 'none';
    }
  },

  stopListening() {
    this.isListening = false;
    const chatMic = document.getElementById('chat-mic');
    if (chatMic) chatMic.classList.remove('listening');
    const input = document.getElementById('chat-input');
    if (input && input.placeholder === "Listening...") input.placeholder = "Ask me anything about your academics...";
  },

  speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const cleanText = text.replace(/[*_#]/g, '').replace(/\[.*?\]\(.*?\)/g, '');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'en-US';
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    
    utterance.onstart = () => {
      const stopBtn = document.getElementById('stop-audio-btn');
      const micBtn = document.getElementById('chat-mic');
      if (stopBtn) stopBtn.style.display = 'flex';
      if (micBtn) micBtn.style.display = 'none';
    };
    
    utterance.onend = () => {
      const stopBtn = document.getElementById('stop-audio-btn');
      const micBtn = document.getElementById('chat-mic');
      if (stopBtn) stopBtn.style.display = 'none';
      if (micBtn) micBtn.style.display = 'flex';
    };

    window.speechSynthesis.speak(utterance);
  },
  
  stopSpeaking() {
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    const stopBtn = document.getElementById('stop-audio-btn');
    const micBtn = document.getElementById('chat-mic');
    if (stopBtn) stopBtn.style.display = 'none';
    if (micBtn) micBtn.style.display = 'flex';
  }
};

/* ═══════════════════════════════
   TIMETABLE VIEW
═══════════════════════════════ */
const TimetableView = {
  data: {
    "A": {"schedule": [["BDA 614B", "MAD 614B", "CN 616", "BDA 616", "", "PROB.SOLV 604", "", "BDA 604"], ["MAD 612", "CN 612", "MAD-LAB 612", "", "RL 612", "OE (NPTEL-605)", "OE (NPTEL-605)", "MAD 605"], ["RL 611", "", "BDA 618", "RL 618", "LIB", "MINORS/HONORS", "", "CN 605"], ["CN 618", "RL 618", "CN 606", "", "", "MINORS/HONORS", "", "RL 605"], ["SS 617", "", "PROB.SOLV 605", "", "", "MINORS/HONORS", "", "BDA 605"], ["PROB.SOLV 611", "", "BDA 612", "MAD-LAB 612", "", "IDP 605", "", ""]]},
    "B": {"schedule": [["BDA 618", "CN 618", "RL 618", "SS 618", "", "MAD-LAB 611", "", "MAD 611"], ["RL 607", "", "MAD 617", "RL 619", "LIB", "OE (NPTEL-614B)", "OE (NPTEL-614B)", "RL 614B"], ["PROB.SOLV 617", "", "BDA 612", "MAD-LAB 612", "", "MINORS/HONORS", "", "CN 614B"], ["PROB.SOLV 612", "", "CN 617", "BDA 617", "", "MINORS/HONORS", "", "BDA 614B"], ["RL 612", "MAD 612", "CN 612", "", "", "MINORS/HONORS", "", "CN 614B"], ["CN 612", "BDA 612", "PROB.SOLV 615", "", "", "IDP 604", "", ""]]},
    "C": {"schedule": [["RL 601B", "CN 601B", "PROB.SOLV 617", "", "", "MAD-LAB 612", "", "MAD 612"], ["BDA 618", "CN 618", "SS 607", "", "LIB", "OE (NPTEL-618)", "OE (NPTEL-618)", "CN 618"], ["PROB.SOLV 612", "", "RL 617", "BDA 617", "", "MINORS/HONORS", "", "BDA 618"], ["PROB.SOLV 617", "", "RL 612", "MAD-LAB 612", "", "MINORS/HONORS", "", "RL 618"], ["CN 614B", "BDA 614B", "MAD 608", "RL 608", "", "MINORS/HONORS", "", "RL 618"], ["BDA 618", "MAD 618", "CN 617", "", "", "IDP 612", "", ""]]},
    "D": {"schedule": [["MAD 612", "BDA 612", "CN 615", "", "", "PROB.SOLV 605", "", "CN 605"], ["CN 614B", "RL 614B", "LIB", "MAD-LAB 611", "", "OE (NPTEL-614)", "OE (NPTEL-614)", "RL 614"], ["MAD 616", "BDA 616", "CN 614B", "SS-LAB 614B", "", "MINORS/HONORS", "", "BDA 614"], ["BDA-LAB 616", "", "PROB.SOLV 616", "", "", "MINORS/HONORS", "", "MAD 614"], ["PROB.SOLV 616", "", "RL 611", "MAD-LAB 611", "", "MINORS/HONORS", "", "CN 614"], ["RL 615", "", "CN 618", "RL 618", "BDA 618", "IDP 615", "", ""]]},
    "E": {"schedule": [["PROB.SOLV 617", "", "MAD 607", "RL 607", "", "OE (NPTEL-608)", "OE (NPTEL-608)", "CN 608"], ["PROB.SOLV 611", "", "CN 615", "", "", "MAD-LAB 611", "", "MAD 611"], ["RL 618", "MAD 618", "PROB.SOLV 501B", "", "", "MINORS/HONORS", "", "RL 611"], ["RL 614B", "CN 614B", "BDA 614B", "SS 614B", "", "MINORS/HONORS", "", "BDA 611"], ["BDA 604", "", "LIB", "CN 618", "BDA 618", "MINORS/HONORS", "", "CN 611"], ["CN 614A", "BDA 614A", "RL 611", "MAD-LAB 611", "", "IDP 601B", "", ""]]}
  },

  init() { this.render(); },

  render() {
    const container = document.getElementById('tt-container');
    const secSelect = document.getElementById('tt-section-select');
    if (!container || !secSelect) return;

    const section = secSelect.value;
    const td = this.data[section];
    if (!td) return;

    const times = [
      "08:15 AM - 09:05 AM", "09:05 AM - 09:55 AM", "10:10 AM - 11:00 AM",
      "11:00 AM - 11:50 AM", "11:50 AM - 12:40 PM", "01:40 PM - 02:30 PM",
      "02:30 PM - 03:20 PM", "03:20 PM - 04:30 PM"
    ];
    const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT"];

    let html = '<table class="tt-table"><thead><tr><th>Time</th>';
    days.forEach(d => html += `<th>${d}</th>`);
    html += '</tr></thead><tbody>';

    for (let i = 0; i < times.length; i++) {
      html += `<tr><td class="tt-time">${times[i].replace(' - ', '<br>')}</td>`;
      for (let j = 0; j < days.length; j++) {
        const val = td.schedule[j][i];
        if (val) {
          html += `<td>${val.replace(/\\n/g, '<br>')}</td>`;
        } else {
          html += `<td class="tt-cell-empty">—</td>`;
        }
      }
      html += '</tr>';
    }
    
    html += '</tbody></table>';
    container.innerHTML = html;
  }
};
