document.addEventListener("DOMContentLoaded", () => {
  const $ = (selector) => document.querySelector(selector);
  const calendarGrid = $("#calendarGrid");
  const monthNames = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  const weekdayNames = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  let selectedDate = new Date(today);
  let reminders = readStore("calendarReminders", []);
  let weeklyTasks = readStore("weeklyTasks", []);
  let monthlyTasks = readStore("monthlyTasks", []);
  let notified = readStore("sentNotifications", []);
  let toastTimer;

  function readStore(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; }
    catch { return fallback; }
  }
  function writeStore(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  }
  function parseDate(key) {
    const [year, month, day] = key.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  function sameDay(a, b) { return dateKey(a) === dateKey(b); }
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  }
  function showToast(message) {
    const toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
  }
  function renderCalendar() {
    $("#monthTitle").innerHTML = `${monthNames[displayedMonth.getMonth()]} <span id="yearTitle">${displayedMonth.getFullYear()}</span>`;
    const first = new Date(displayedMonth.getFullYear(), displayedMonth.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    calendarGrid.innerHTML = "";
    for (let i = 0; i < 35; i++) {
      const date = new Date(start);
      date.setDate(start.getDate() + i);
      const key = dateKey(date);
      const dayReminders = reminders.filter(item => item.date === key);
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "day-cell";
      if (date.getMonth() !== displayedMonth.getMonth()) cell.classList.add("other-month");
      if (sameDay(date, today)) cell.classList.add("today");
      if (sameDay(date, selectedDate)) cell.classList.add("selected");
      const postits = dayReminders.slice(0, 3).map(item =>
        `<span class="mini-postit postit-${item.color}">${escapeHTML(item.text)}</span>`).join("");
      const more = dayReminders.length > 3 ? `<span class="more-postits">+${dayReminders.length - 3} mais</span>` : "";
      cell.innerHTML = `<span class="day-number">${date.getDate()}</span><span class="day-postits">${postits}${more}</span>`;
      cell.setAttribute("aria-label", `${date.getDate()} de ${monthNames[date.getMonth()]}, ${dayReminders.length} lembretes`);
      cell.addEventListener("click", () => {
        selectedDate = date;
        if (date.getMonth() !== displayedMonth.getMonth()) displayedMonth = new Date(date.getFullYear(), date.getMonth(), 1);
        renderAll();
      });
      cell.addEventListener("dblclick", () => openModal());
      calendarGrid.appendChild(cell);
    }
  }
  function renderDay() {
    const key = dateKey(selectedDate);
    $("#selectedDateLabel").textContent = `${weekdayNames[selectedDate.getDay()]}, ${selectedDate.getDate()} de ${monthNames[selectedDate.getMonth()]}`;
    const list = reminders.filter(item => item.date === key).sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
    $("#dayCount").textContent = list.length;
    const container = $("#dayNotes");
    container.classList.toggle("empty-state", list.length === 0);
    container.innerHTML = list.length ? list.map(item => `
      <article class="postit postit-${item.color}">
        <button class="delete-postit" type="button" data-id="${item.id}" aria-label="Excluir lembrete">×</button>
        <p>${escapeHTML(item.text)}</p>
        ${item.time ? `<time>◷ ${item.time}</time>` : ""}
      </article>`).join("") : "Nenhum lembrete por aqui. Adicione um! 🌱";
  }
  function renderTasks(items, listSelector, countSelector) {
    const list = $(listSelector);
    const done = items.filter(item => item.done).length;
    $(countSelector).textContent = `${done}/${items.length}`;
    list.innerHTML = items.length ? items.map(item => `
      <li class="${item.done ? "done" : ""}">
        <input type="checkbox" data-id="${item.id}" aria-label="Concluir tarefa" ${item.done ? "checked" : ""}>
        <span class="task-text">${escapeHTML(item.text)}</span>
        <button class="remove-task" type="button" data-id="${item.id}" aria-label="Excluir tarefa">×</button>
      </li>`).join("") : `<li style="color:#746b58;font-size:14px">Sua lista está livre por enquanto.</li>`;
  }
  function renderAll() {
    renderCalendar();
    renderDay();
    renderTasks(weeklyTasks, "#weeklyList", "#weeklyCount");
    renderTasks(monthlyTasks, "#monthlyList", "#monthlyCount");
  }
  function addTask(inputSelector, items, storageKey) {
    const input = $(inputSelector);
    const text = input.value.trim();
    if (!text) return;
    items.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()), text, done: false });
    writeStore(storageKey, items);
    input.value = "";
    renderAll();
  }
  function addReminder(text, time, color, date = selectedDate) {
    if (!text.trim()) return;
    reminders.push({ id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()), text: text.trim(), time, color, date: dateKey(date), notified: false });
    writeStore("calendarReminders", reminders);
    renderAll();
    showToast("Post-it guardado no seu calendário! ✦");
    if (time && dateKey(date) === dateKey(today)) requestNotificationPermission();
  }
  function openModal() {
    $("#modalDate").textContent = `${selectedDate.getDate()} de ${monthNames[selectedDate.getMonth()]} de ${selectedDate.getFullYear()}`;
    $("#reminderModal").hidden = false;
    $("#modalText").focus();
  }
  function closeModal() { $("#reminderModal").hidden = true; }
  function requestNotificationPermission() {
    if (!("Notification" in window)) { showToast("Este navegador não oferece notificações."); return; }
    if (Notification.permission === "granted") { showToast("Notificações ativadas neste navegador."); return; }
    if (Notification.permission === "denied") { showToast("As notificações estão bloqueadas nas permissões do navegador."); return; }
    Notification.requestPermission().then(permission => showToast(permission === "granted" ? "Notificações ativadas! 🔔" : "Notificações não foram ativadas."));
  }
  function checkReminders() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const now = new Date();
    const key = dateKey(now);
    const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    reminders.forEach(item => {
      const stamp = `${item.date}T${item.time}`;
      if (item.date === key && item.time && item.time <= currentTime && !notified.includes(item.id)) {
        new Notification("Lembrete • Meu cantinho", { body: item.text, tag: item.id });
        notified.push(item.id);
        writeStore("sentNotifications", notified);
      }
    });
  }

  $("#prevMonth").addEventListener("click", () => { displayedMonth.setMonth(displayedMonth.getMonth() - 1); renderCalendar(); });
  $("#nextMonth").addEventListener("click", () => { displayedMonth.setMonth(displayedMonth.getMonth() + 1); renderCalendar(); });
  $("#todayBtn").addEventListener("click", () => { selectedDate = new Date(today); displayedMonth = new Date(today.getFullYear(), today.getMonth(), 1); renderAll(); });
  $("#notificationBtn").addEventListener("click", requestNotificationPermission);
  $("#sidebarToggle").addEventListener("click", () => {
    const collapsed = $("#notebook").classList.toggle("collapsed");
    $("#sidebarToggle").setAttribute("aria-expanded", String(!collapsed));
  });
  $("#reminderForm").addEventListener("submit", event => {
    event.preventDefault();
    addReminder($("#reminderText").value, $("#reminderTime").value, $("#reminderColor").value);
    $("#reminderText").value = ""; $("#reminderTime").value = "";
  });
  $("#dayNotes").addEventListener("click", event => {
    const button = event.target.closest(".delete-postit");
    if (!button) return;
    reminders = reminders.filter(item => item.id !== button.dataset.id);
    writeStore("calendarReminders", reminders); renderAll(); showToast("Post-it removido.");
  });
  $("#weeklyForm").addEventListener("submit", event => { event.preventDefault(); addTask("#weeklyInput", weeklyTasks, "weeklyTasks"); });
  $("#monthlyForm").addEventListener("submit", event => { event.preventDefault(); addTask("#monthlyInput", monthlyTasks, "monthlyTasks"); });
  function taskListHandler(items, storageKey, listSelector) {
    $(listSelector).addEventListener("click", event => {
      const id = event.target.dataset.id;
      if (!id) return;
      if (event.target.matches('input[type="checkbox"]')) {
        const task = items.find(item => item.id === id);
        if (task) task.done = event.target.checked;
      } else if (event.target.classList.contains("remove-task")) {
        const index = items.findIndex(item => item.id === id);
        if (index >= 0) items.splice(index, 1);
      } else return;
      writeStore(storageKey, items); renderAll();
    });
  }
  taskListHandler(weeklyTasks, "weeklyTasks", "#weeklyList");
  taskListHandler(monthlyTasks, "monthlyTasks", "#monthlyList");
  $("#freeNotes").value = localStorage.getItem("freeNotes") || "";
  $("#freeNotes").addEventListener("input", () => {
    localStorage.setItem("freeNotes", $("#freeNotes").value);
    $("#saveHint").textContent = "Salvo automaticamente ✓";
  });
  $("#modalForm").addEventListener("submit", event => {
    event.preventDefault();
    addReminder($("#modalText").value, $("#modalTime").value, $("#modalColor").value);
    $("#modalText").value = ""; $("#modalTime").value = ""; closeModal();
  });
  $("#closeModal").addEventListener("click", closeModal);
  $("#reminderModal").addEventListener("click", event => { if (event.target === $("#reminderModal")) closeModal(); });
  $("#todayLabel").textContent = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(today);
  renderAll();
  checkReminders();
  setInterval(checkReminders, 15000);
});
