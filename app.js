/* ========================================
   CaloriQ — Application Logic
   ======================================== */

(function () {
  'use strict';

  // ---- Constants ----
  const STORAGE_KEYS = {
    entries: 'caloriq_entries',
    settings: 'caloriq_settings',
    presets: 'caloriq_presets',
  };

  const DEFAULT_SETTINGS = {
    calorieGoal: 2000,
    proteinGoal: 150,
    carbsGoal: 250,
    fatGoal: 65,
    userName: '',
  };

  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const RING_CIRCUMFERENCE = 2 * Math.PI * 85; // ~534.07

  // ---- State ----
  let settings = { ...DEFAULT_SETTINGS };
  let entries = [];
  let presets = [];
  let confirmCallback = null;

  // ---- Helpers ----
  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function dateKey(date) {
    return date.toISOString().slice(0, 10);
  }

  function formatDate(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  // ---- Storage ----
  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.entries);
      entries = raw ? JSON.parse(raw) : [];
    } catch {
      entries = [];
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.settings);
      settings = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS };
    } catch {
      settings = { ...DEFAULT_SETTINGS };
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.presets);
      presets = raw ? JSON.parse(raw) : [];
    } catch {
      presets = [];
    }
  }

  function saveEntries() {
    localStorage.setItem(STORAGE_KEYS.entries, JSON.stringify(entries));
  }

  function saveSettings() {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }

  function savePresets() {
    localStorage.setItem(STORAGE_KEYS.presets, JSON.stringify(presets));
  }

  // ---- DOM References ----
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  // Navigation
  const navLinks = $$('.nav-link');
  const views = $$('.view');

  // Dashboard
  const greetingEl = $('#greeting');
  const dateDisplayEl = $('#date-display');
  const caloriesConsumedEl = $('#calories-consumed');
  const caloriesGoalDisplayEl = $('#calories-goal-display');
  const ringProgress = $('#ring-progress');
  const proteinTotal = $('#protein-total');
  const carbsTotal = $('#carbs-total');
  const fatTotal = $('#fat-total');
  const proteinBar = $('#protein-bar');
  const carbsBar = $('#carbs-bar');
  const fatBar = $('#fat-bar');
  const proteinGoalText = $('#protein-goal-text');
  const carbsGoalText = $('#carbs-goal-text');
  const fatGoalText = $('#fat-goal-text');
  const weeklyChart = $('#weekly-chart');
  const streakCount = $('#streak-count');

  // Meal sections
  const mealContainers = {
    breakfast: $('#breakfast-items'),
    lunch: $('#lunch-items'),
    dinner: $('#dinner-items'),
    snacks: $('#snacks-items'),
  };
  const mealCalLabels = {
    breakfast: $('#breakfast-cal'),
    lunch: $('#lunch-cal'),
    dinner: $('#dinner-cal'),
    snacks: $('#snacks-cal'),
  };

  // Modal
  const modalOverlay = $('#modal-overlay');
  const modalTitle = $('#modal-title');
  const foodForm = $('#food-form');
  const editEntryId = $('#edit-entry-id');
  const foodNameInput = $('#food-name');
  const foodCaloriesInput = $('#food-calories');
  const foodServingInput = $('#food-serving');
  const foodProteinInput = $('#food-protein');
  const foodCarbsInput = $('#food-carbs');
  const foodFatInput = $('#food-fat');
  const mealBtns = $$('.meal-btn');
  const btnSubmitFood = $('#btn-submit-food');
  const modalPresetsContainer = $('#modal-presets');

  // Preset Modal
  const presetModalOverlay = $('#preset-modal-overlay');
  const presetForm = $('#preset-form');

  // Confirm Modal
  const confirmModalOverlay = $('#confirm-modal-overlay');
  const confirmTitle = $('#confirm-title');
  const confirmMessage = $('#confirm-message');

  // Settings
  const settingCalories = $('#setting-calories');
  const settingProtein = $('#setting-protein');
  const settingCarbs = $('#setting-carbs');
  const settingFat = $('#setting-fat');
  const settingName = $('#setting-name');
  const presetsListEl = $('#presets-list');

  // History
  const historyList = $('#history-list');
  const historyEmpty = $('#history-empty');

  // Toast
  const toastContainer = $('#toast-container');

  // ---- Navigation ----
  function switchView(viewName) {
    views.forEach((v) => v.classList.remove('active'));
    navLinks.forEach((l) => l.classList.remove('active'));
    const targetView = $(`#view-${viewName}`);
    const targetNav = $(`#nav-${viewName}`);
    if (targetView) targetView.classList.add('active');
    if (targetNav) targetNav.classList.add('active');

    if (viewName === 'history') renderHistory();
  }

  navLinks.forEach((link) => {
    link.addEventListener('click', () => {
      switchView(link.dataset.view);
    });
  });

  // ---- Greeting ----
  function updateGreeting() {
    const hour = new Date().getHours();
    let greeting = 'Good evening';
    if (hour < 12) greeting = 'Good morning';
    else if (hour < 17) greeting = 'Good afternoon';

    const name = settings.userName ? `, ${settings.userName}` : '';
    greetingEl.textContent = `${greeting}${name} 👋`;

    const today = new Date();
    dateDisplayEl.textContent = formatDate(todayKey());
  }

  // ---- Dashboard Rendering ----
  function getTodayEntries() {
    const key = todayKey();
    return entries.filter((e) => e.date === key);
  }

  function calcTotals(entryList) {
    return entryList.reduce(
      (acc, e) => {
        const servings = e.servings || 1;
        acc.calories += (e.calories || 0) * servings;
        acc.protein += (e.protein || 0) * servings;
        acc.carbs += (e.carbs || 0) * servings;
        acc.fat += (e.fat || 0) * servings;
        return acc;
      },
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    );
  }

  function renderDashboard() {
    const todayItems = getTodayEntries();
    const totals = calcTotals(todayItems);

    // Ring
    const pct = clamp(totals.calories / settings.calorieGoal, 0, 1);
    const offset = RING_CIRCUMFERENCE * (1 - pct);
    ringProgress.style.strokeDashoffset = offset;
    ringProgress.classList.toggle('over-budget', totals.calories > settings.calorieGoal);

    // Animate calories number
    animateNumber(caloriesConsumedEl, totals.calories);
    caloriesGoalDisplayEl.textContent = settings.calorieGoal;

    // Macros
    proteinTotal.textContent = `${Math.round(totals.protein)}g`;
    carbsTotal.textContent = `${Math.round(totals.carbs)}g`;
    fatTotal.textContent = `${Math.round(totals.fat)}g`;

    proteinBar.style.width = `${clamp((totals.protein / settings.proteinGoal) * 100, 0, 100)}%`;
    carbsBar.style.width = `${clamp((totals.carbs / settings.carbsGoal) * 100, 0, 100)}%`;
    fatBar.style.width = `${clamp((totals.fat / settings.fatGoal) * 100, 0, 100)}%`;

    proteinGoalText.textContent = `Goal: ${settings.proteinGoal}g`;
    carbsGoalText.textContent = `Goal: ${settings.carbsGoal}g`;
    fatGoalText.textContent = `Goal: ${settings.fatGoal}g`;

    // Meals
    ['breakfast', 'lunch', 'dinner', 'snacks'].forEach((meal) => {
      const items = todayItems.filter((e) => e.meal === meal);
      const mealTotal = items.reduce((s, e) => s + (e.calories || 0) * (e.servings || 1), 0);
      mealCalLabels[meal].textContent = `${Math.round(mealTotal)} kcal`;
      renderMealItems(meal, items);
    });

    // Weekly chart
    renderWeeklyChart();

    // Streak
    updateStreak();
  }

  function animateNumber(el, target) {
    const current = parseInt(el.textContent) || 0;
    if (current === Math.round(target)) return;
    const diff = target - current;
    const steps = 30;
    let step = 0;
    const interval = setInterval(() => {
      step++;
      const val = Math.round(current + (diff * step) / steps);
      el.textContent = val;
      if (step >= steps) {
        el.textContent = Math.round(target);
        clearInterval(interval);
      }
    }, 16);
  }

  function renderMealItems(meal, items) {
    const container = mealContainers[meal];
    if (items.length === 0) {
      container.innerHTML = `<div class="meal-items-empty">No items yet</div>`;
      return;
    }

    container.innerHTML = items
      .map(
        (item) => `
      <div class="meal-item" data-id="${item.id}">
        <div class="meal-item-info">
          <div class="meal-item-name">${escapeHtml(item.name)}</div>
          <div class="meal-item-meta">${item.servings > 1 ? item.servings + ' servings • ' : ''}${item.protein ? Math.round(item.protein * (item.servings || 1)) + 'P ' : ''}${item.carbs ? Math.round(item.carbs * (item.servings || 1)) + 'C ' : ''}${item.fat ? Math.round(item.fat * (item.servings || 1)) + 'F' : ''}</div>
        </div>
        <span class="meal-item-cal">${Math.round((item.calories || 0) * (item.servings || 1))} kcal</span>
        <div class="meal-item-actions">
          <button class="btn-icon btn-edit-entry" data-id="${item.id}" title="Edit">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
              <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
            </svg>
          </button>
          <button class="btn-icon btn-delete-entry" data-id="${item.id}" title="Delete">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="3 6 5 6 21 6"/>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
            </svg>
          </button>
        </div>
      </div>
    `
      )
      .join('');

    // Attach edit/delete events
    container.querySelectorAll('.btn-edit-entry').forEach((btn) => {
      btn.addEventListener('click', () => openEditModal(btn.dataset.id));
    });
    container.querySelectorAll('.btn-delete-entry').forEach((btn) => {
      btn.addEventListener('click', () => deleteEntry(btn.dataset.id));
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  // ---- Weekly Chart ----
  function renderWeeklyChart() {
    const today = new Date();
    const todayDay = today.getDay();
    const bars = [];

    for (let i = 0; i < 7; i++) {
      const d = new Date(today);
      d.setDate(d.getDate() - (6 - i));
      const key = dateKey(d);
      const dayEntries = entries.filter((e) => e.date === key);
      const total = calcTotals(dayEntries).calories;
      const isToday = key === todayKey();
      bars.push({ label: DAYS[d.getDay()], total, isToday, key });
    }

    const maxVal = Math.max(settings.calorieGoal, ...bars.map((b) => b.total));

    weeklyChart.innerHTML = bars
      .map((bar) => {
        const pct = maxVal > 0 ? (bar.total / maxVal) * 100 : 0;
        const isOver = bar.total > settings.calorieGoal;
        return `
        <div class="week-bar-wrap">
          <div class="week-cal-label">${bar.total > 0 ? Math.round(bar.total) : ''}</div>
          <div class="week-bar-track">
            <div class="week-bar ${isOver ? 'over' : ''} ${bar.isToday ? 'today' : ''}" style="height: ${Math.max(pct, 3)}%"></div>
          </div>
          <span class="week-label ${bar.isToday ? 'today' : ''}">${bar.label}</span>
        </div>
      `;
      })
      .join('');
  }

  // ---- Streak ----
  function updateStreak() {
    let streak = 0;
    const d = new Date();

    // Check if today has entries — if not, start checking from yesterday
    const todayEntries = entries.filter((e) => e.date === dateKey(d));
    if (todayEntries.length === 0) {
      d.setDate(d.getDate() - 1);
    }

    while (true) {
      const key = dateKey(d);
      const dayEntries = entries.filter((e) => e.date === key);
      if (dayEntries.length > 0) {
        streak++;
        d.setDate(d.getDate() - 1);
      } else {
        break;
      }
    }

    streakCount.textContent = streak;
  }

  // ---- Add / Edit Food Modal ----
  function openAddModal() {
    editEntryId.value = '';
    modalTitle.textContent = 'Add Food';
    btnSubmitFood.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
      </svg> Add Entry`;
    foodForm.reset();
    foodServingInput.value = '1';
    setActiveMeal('breakfast');
    renderModalPresets();
    modalOverlay.classList.add('active');
    setTimeout(() => foodNameInput.focus(), 100);
  }

  function openEditModal(entryId) {
    const entry = entries.find((e) => e.id === entryId);
    if (!entry) return;

    editEntryId.value = entryId;
    modalTitle.textContent = 'Edit Food';
    btnSubmitFood.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="20 6 9 17 4 12"/>
      </svg> Save Changes`;
    foodNameInput.value = entry.name;
    foodCaloriesInput.value = entry.calories;
    foodServingInput.value = entry.servings || 1;
    foodProteinInput.value = entry.protein || '';
    foodCarbsInput.value = entry.carbs || '';
    foodFatInput.value = entry.fat || '';
    setActiveMeal(entry.meal);
    renderModalPresets();
    modalOverlay.classList.add('active');
    setTimeout(() => foodNameInput.focus(), 100);
  }

  function closeModal() {
    modalOverlay.classList.remove('active');
  }

  function setActiveMeal(meal) {
    mealBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.meal === meal);
    });
  }

  function getSelectedMeal() {
    const active = document.querySelector('.meal-btn.active');
    return active ? active.dataset.meal : 'breakfast';
  }

  // Meal button clicks
  mealBtns.forEach((btn) => {
    btn.addEventListener('click', () => setActiveMeal(btn.dataset.meal));
  });

  // ---- Modal Presets ----
  function renderModalPresets() {
    if (presets.length === 0) {
      modalPresetsContainer.innerHTML = '';
      return;
    }
    modalPresetsContainer.innerHTML = presets
      .map(
        (p, i) =>
          `<button type="button" class="modal-preset-btn" data-index="${i}">${escapeHtml(p.name)} (${p.calories} kcal)</button>`
      )
      .join('');

    modalPresetsContainer.querySelectorAll('.modal-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const p = presets[parseInt(btn.dataset.index)];
        if (p) {
          foodNameInput.value = p.name;
          foodCaloriesInput.value = p.calories;
          foodProteinInput.value = p.protein || '';
          foodCarbsInput.value = p.carbs || '';
          foodFatInput.value = p.fat || '';
        }
      });
    });
  }

  // ---- Form Submission ----
  foodForm.addEventListener('submit', (e) => {
    e.preventDefault();

    const name = foodNameInput.value.trim();
    const calories = parseFloat(foodCaloriesInput.value) || 0;
    const servings = parseFloat(foodServingInput.value) || 1;
    const protein = parseFloat(foodProteinInput.value) || 0;
    const carbs = parseFloat(foodCarbsInput.value) || 0;
    const fat = parseFloat(foodFatInput.value) || 0;
    const meal = getSelectedMeal();

    if (!name) {
      showToast('Please enter a food name', 'error');
      return;
    }

    const editId = editEntryId.value;

    if (editId) {
      // Edit mode
      const idx = entries.findIndex((e) => e.id === editId);
      if (idx !== -1) {
        entries[idx] = {
          ...entries[idx],
          name,
          calories,
          servings,
          protein,
          carbs,
          fat,
          meal,
        };
        showToast('Entry updated successfully', 'success');
      }
    } else {
      // Add mode
      entries.push({
        id: uid(),
        date: todayKey(),
        name,
        calories,
        servings,
        protein,
        carbs,
        fat,
        meal,
        createdAt: Date.now(),
      });
      showToast(`${name} added to ${meal}`, 'success');
    }

    saveEntries();
    closeModal();
    renderDashboard();
  });

  // ---- Delete Entry ----
  function deleteEntry(entryId) {
    showConfirm('Delete Entry', 'Remove this food item?', () => {
      entries = entries.filter((e) => e.id !== entryId);
      saveEntries();
      renderDashboard();
      showToast('Entry deleted', 'info');
    });
  }

  // ---- History ----
  function renderHistory() {
    // Group entries by date
    const grouped = {};
    entries.forEach((e) => {
      if (!grouped[e.date]) grouped[e.date] = [];
      grouped[e.date].push(e);
    });

    const dates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

    if (dates.length === 0) {
      historyEmpty.style.display = 'flex';
      historyList.querySelectorAll('.history-day').forEach((el) => el.remove());
      return;
    }

    historyEmpty.style.display = 'none';

    historyList.innerHTML = '';
    historyList.appendChild(historyEmpty);

    dates.forEach((dateStr) => {
      const dayEntries = grouped[dateStr];
      const totals = calcTotals(dayEntries);
      const isToday = dateStr === todayKey();

      const dayEl = document.createElement('div');
      dayEl.className = 'history-day';
      dayEl.innerHTML = `
        <div class="history-day-header">
          <span class="history-day-date">${isToday ? 'Today' : formatDate(dateStr)}</span>
          <div class="history-day-stats">
            <span class="history-stat"><span class="dot cal"></span>${Math.round(totals.calories)} kcal</span>
            <span class="history-stat"><span class="dot pro"></span>${Math.round(totals.protein)}g P</span>
            <span class="history-stat"><span class="dot car"></span>${Math.round(totals.carbs)}g C</span>
            <span class="history-stat"><span class="dot ft"></span>${Math.round(totals.fat)}g F</span>
          </div>
          <svg class="history-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="6 9 12 15 18 9"/>
          </svg>
        </div>
        <div class="history-day-body">
          ${dayEntries
            .map(
              (e) => `
            <div class="history-entry">
              <div>
                <div class="history-entry-name">${escapeHtml(e.name)}</div>
                <div class="history-entry-meal">${e.meal}</div>
              </div>
              <span class="history-entry-cal">${Math.round((e.calories || 0) * (e.servings || 1))} kcal</span>
            </div>
          `
            )
            .join('')}
        </div>
      `;

      dayEl.querySelector('.history-day-header').addEventListener('click', () => {
        dayEl.classList.toggle('expanded');
      });

      historyList.appendChild(dayEl);
    });
  }

  // ---- Settings ----
  function loadSettingsUI() {
    settingCalories.value = settings.calorieGoal;
    settingProtein.value = settings.proteinGoal;
    settingCarbs.value = settings.carbsGoal;
    settingFat.value = settings.fatGoal;
    settingName.value = settings.userName;
    renderPresetsList();
  }

  function renderPresetsList() {
    if (presets.length === 0) {
      presetsListEl.innerHTML = '<span style="color:var(--text-muted);font-size:0.82rem;">No presets saved yet.</span>';
      return;
    }
    presetsListEl.innerHTML = presets
      .map(
        (p, i) => `
      <div class="preset-chip">
        <span>${escapeHtml(p.name)} — ${p.calories} kcal</span>
        <span class="preset-remove" data-index="${i}" title="Remove preset">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3">
            <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </span>
      </div>
    `
      )
      .join('');

    presetsListEl.querySelectorAll('.preset-remove').forEach((btn) => {
      btn.addEventListener('click', () => {
        presets.splice(parseInt(btn.dataset.index), 1);
        savePresets();
        renderPresetsList();
        showToast('Preset removed', 'info');
      });
    });
  }

  // Save settings button
  $('#btn-save-settings').addEventListener('click', () => {
    settings.calorieGoal = parseInt(settingCalories.value) || 2000;
    settings.proteinGoal = parseInt(settingProtein.value) || 150;
    settings.carbsGoal = parseInt(settingCarbs.value) || 250;
    settings.fatGoal = parseInt(settingFat.value) || 65;
    settings.userName = settingName.value.trim();
    saveSettings();
    updateGreeting();
    renderDashboard();
    showToast('Settings saved!', 'success');
  });

  // Export data
  $('#btn-export-data').addEventListener('click', () => {
    const data = {
      entries,
      settings,
      presets,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `caloriq_export_${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Data exported!', 'success');
  });

  // Import data
  const importFileInput = $('#import-file-input');
  $('#btn-import-data').addEventListener('click', () => importFileInput.click());

  importFileInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (data.entries) {
          entries = data.entries;
          saveEntries();
        }
        if (data.settings) {
          settings = { ...DEFAULT_SETTINGS, ...data.settings };
          saveSettings();
          loadSettingsUI();
        }
        if (data.presets) {
          presets = data.presets;
          savePresets();
          renderPresetsList();
        }
        updateGreeting();
        renderDashboard();
        showToast('Data imported successfully!', 'success');
      } catch {
        showToast('Invalid file format', 'error');
      }
    };
    reader.readAsText(file);
    importFileInput.value = '';
  });

  // ---- Clear History ----
  $('#btn-clear-history').addEventListener('click', () => {
    showConfirm('Clear All Data', 'This will delete ALL food entries. This cannot be undone.', () => {
      entries = [];
      saveEntries();
      renderDashboard();
      renderHistory();
      showToast('All data cleared', 'info');
    });
  });

  // ---- Preset Modal ----
  $('#btn-add-preset').addEventListener('click', () => {
    presetForm.reset();
    presetModalOverlay.classList.add('active');
    setTimeout(() => $('#preset-name').focus(), 100);
  });

  $('#btn-close-preset-modal').addEventListener('click', () => {
    presetModalOverlay.classList.remove('active');
  });

  presetModalOverlay.addEventListener('click', (e) => {
    if (e.target === presetModalOverlay) presetModalOverlay.classList.remove('active');
  });

  presetForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#preset-name').value.trim();
    const calories = parseInt($('#preset-calories').value) || 0;
    const protein = parseFloat($('#preset-protein').value) || 0;
    const carbs = parseFloat($('#preset-carbs').value) || 0;
    const fat = parseFloat($('#preset-fat').value) || 0;

    if (!name) {
      showToast('Please enter a preset name', 'error');
      return;
    }

    presets.push({ name, calories, protein, carbs, fat });
    savePresets();
    renderPresetsList();
    presetModalOverlay.classList.remove('active');
    showToast(`Preset "${name}" saved!`, 'success');
  });

  // ---- Confirm Modal ----
  function showConfirm(title, message, onConfirm) {
    confirmTitle.textContent = title;
    confirmMessage.textContent = message;
    confirmCallback = onConfirm;
    confirmModalOverlay.classList.add('active');
  }

  $('#btn-confirm-ok').addEventListener('click', () => {
    confirmModalOverlay.classList.remove('active');
    if (confirmCallback) confirmCallback();
    confirmCallback = null;
  });

  $('#btn-confirm-cancel').addEventListener('click', () => {
    confirmModalOverlay.classList.remove('active');
    confirmCallback = null;
  });

  confirmModalOverlay.addEventListener('click', (e) => {
    if (e.target === confirmModalOverlay) {
      confirmModalOverlay.classList.remove('active');
      confirmCallback = null;
    }
  });

  // ---- Toast ----
  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.classList.add('toast-exit');
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // ---- Modal Events ----
  $('#btn-add-food').addEventListener('click', openAddModal);
  $('#btn-close-modal').addEventListener('click', closeModal);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });

  // Close modals on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      presetModalOverlay.classList.remove('active');
      confirmModalOverlay.classList.remove('active');
      confirmCallback = null;
    }
  });

  // ---- Initialize ----
  function init() {
    loadData();
    loadSettingsUI();
    updateGreeting();
    renderDashboard();
  }

  init();
})();
