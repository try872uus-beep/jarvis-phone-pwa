/* ==========================================================================
   J.A.R.V.I.S. MOBILE HUD — STANDALONE OFFLINE-CAPABLE PWA LOGIC
   Zero required backend; zero API keys stored in frontend files.
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEY_TASKS = 'jarvis_pwa_tasks_v1';
  const STORAGE_KEY_INIT = 'jarvis_pwa_tasks_init_v1';
  const STORAGE_KEY_STATUS = 'jarvis_pwa_status_v1';
  const STORAGE_KEY_CLOCK_24H = 'jarvis_pwa_clock24h_v1';
  const STORAGE_KEY_LANG = 'jarvis_pwa_voice_lang_v1';
  const STORAGE_KEY_AUTO_RESTART = 'jarvis_pwa_auto_restart_v1';
  const STORAGE_KEY_SETTINGS = 'jarvis_pwa_settings_v1';

  const TIMER_RADIUS = 76;
  const TIMER_CIRCUMFERENCE = 2 * Math.PI * TIMER_RADIUS;
  const MAX_CONSECUTIVE_RESTARTS = 3;
  const RESTART_COOLDOWN_MS = 450;

  const SAMPLE_BRIEFING = {
    priorities: [
      'Finish scripting intro hook for next YouTube video',
      'Complete 25-minute Pomodoro study review on algorithms',
      'Reply to urgent collaboration or project emails',
    ],
    schedule: [
      '09:30 AM — Deep Focus Block (25m Pomodoro)',
      '02:00 PM — YouTube Editing & Thumbnail Draft',
      '06:30 PM — Daily Study Recap & Queue Reset',
    ],
    emails: [
      'Sample: Studio Feedback — Notes on latest video draft',
      'Sample: Weekly Digest — Top developer & creator updates',
    ],
    next_action: 'Start a 25-minute focus timer and tackle your top YouTube priority.',
  };

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (!raw) return { briefingUrl: '', ttsUrl: '' };
      const parsed = JSON.parse(raw);
      return {
        briefingUrl: typeof parsed.briefingUrl === 'string' ? parsed.briefingUrl.trim() : '',
        ttsUrl: typeof parsed.ttsUrl === 'string' ? parsed.ttsUrl.trim() : '',
      };
    } catch {
      return { briefingUrl: '', ttsUrl: '' };
    }
  }

  const state = {
    status: localStorage.getItem(STORAGE_KEY_STATUS) === 'standby' ? 'standby' : 'online',
    clock24h: localStorage.getItem(STORAGE_KEY_CLOCK_24H) !== 'false',
    audioMuted: false,
    tasks: [],
    activeFilter: 'All',
    activeTab: 'core',
    settings: loadSettings(),
    deferredInstallPrompt: null,
    isSpeaking: false,
    activeAudioEl: null,
    isSyncingBriefing: false,
    voice: {
      lang: localStorage.getItem(STORAGE_KEY_LANG) === 'hi-IN' ? 'hi-IN' : 'en-US',
      autoRestart: localStorage.getItem(STORAGE_KEY_AUTO_RESTART) !== 'false',
      userRequestedListen: false,
      isListening: false,
      resumeAfterSpeak: false,
      restartTimer: null,
      consecutiveErrors: 0,
      recognition: null,
      supported: false,
    },
    toastTimer: null,
    timer: {
      modeMinutes: 25,
      remainingSeconds: 25 * 60,
      running: false,
      intervalId: null,
    },
  };

  const el = {
    body: document.body,
    connectionPill: document.getElementById('connection-pill'),
    swStatusPill: document.getElementById('sw-status-pill'),
    statusToggleBtn: document.getElementById('status-toggle-btn'),
    statusLabel: document.getElementById('status-label'),
    voiceMuteBtn: document.getElementById('voice-mute-btn'),
    audioOnIcon: document.getElementById('audio-on-icon'),
    audioOffIcon: document.getElementById('audio-off-icon'),
    openSettingsBtn: document.getElementById('open-settings-btn'),
    closeSettingsBtn: document.getElementById('close-settings-btn'),
    settingsBackdrop: document.getElementById('settings-backdrop'),
    settingsDrawer: document.getElementById('settings-drawer'),
    settingsForm: document.getElementById('settings-form'),
    briefingUrlInput: document.getElementById('briefing-url-input'),
    ttsUrlInput: document.getElementById('tts-url-input'),
    settingsWarning: document.getElementById('settings-warning'),
    resetSettingsBtn: document.getElementById('reset-settings-btn'),
    installPwaBtn: document.getElementById('install-pwa-btn'),
    installStatusText: document.getElementById('install-status-text'),

    navTabs: document.querySelectorAll('.nav-tab'),
    hudViews: document.querySelectorAll('.hud-view'),

    liveClock: document.getElementById('live-clock'),
    clockAmpm: document.getElementById('clock-ampm'),
    liveDate: document.getElementById('live-date'),
    clockFormatBtn: document.getElementById('clock-format-btn'),

    reactorCoreBtn: document.getElementById('reactor-core-btn'),
    reactorTickRing: document.getElementById('reactor-tick-ring'),
    reactorCoilRing: document.getElementById('reactor-coil-ring'),
    coreModeLabel: document.getElementById('core-mode-label'),
    telemetryOutput: document.getElementById('telemetry-output'),
    telemetryPulse: document.getElementById('telemetry-pulse'),
    telemetryTasks: document.getElementById('telemetry-tasks'),

    langEnBtn: document.getElementById('lang-en-btn'),
    langHiBtn: document.getElementById('lang-hi-btn'),
    autoRestartBtn: document.getElementById('auto-restart-btn'),
    micCommandBtn: document.getElementById('mic-command-btn'),
    micStatePill: document.getElementById('mic-state-pill'),
    voiceWaveform: document.getElementById('voice-waveform'),
    micHint: document.getElementById('mic-hint'),
    ttsEngineLabel: document.getElementById('tts-engine-label'),
    transcriptText: document.getElementById('transcript-text'),
    assistantReply: document.getElementById('assistant-reply'),
    quickCommandChips: document.querySelectorAll('.cmd-chip'),

    modeFocusBtn: document.getElementById('mode-focus-btn'),
    modeBreakBtn: document.getElementById('mode-break-btn'),
    timerProgressCircle: document.getElementById('timer-progress-circle'),
    timerDisplay: document.getElementById('timer-display'),
    timerPhaseLabel: document.getElementById('timer-phase-label'),
    timerToggleBtn: document.getElementById('timer-toggle-btn'),
    timerResetBtn: document.getElementById('timer-reset-btn'),

    tasksPanel: document.getElementById('tasks-panel'),
    taskForm: document.getElementById('task-form'),
    taskInput: document.getElementById('task-input'),
    taskCategorySelect: document.getElementById('task-category-select'),
    taskList: document.getElementById('task-list'),
    taskEmptyState: document.getElementById('task-empty-state'),
    tasksCounterBadge: document.getElementById('tasks-counter-badge'),
    tasksProgressBar: document.getElementById('tasks-progress-bar'),
    filterTabs: document.querySelectorAll('.filter-tab'),
    clearCompletedBtn: document.getElementById('clear-completed-btn'),

    syncAppsBtn: document.getElementById('sync-apps-btn'),
    syncAppsLabel: document.getElementById('sync-apps-label'),
    syncSettingsShortcut: document.getElementById('sync-settings-shortcut'),
    briefingSourceBadge: document.getElementById('briefing-source-badge'),
    briefingErrorBanner: document.getElementById('briefing-error-banner'),
    briefingErrorText: document.getElementById('briefing-error-text'),
    briefingNextAction: document.getElementById('briefing-next-action'),
    briefingPrioritiesList: document.getElementById('briefing-priorities-list'),
    briefingPrioritiesCount: document.getElementById('briefing-priorities-count'),
    briefingScheduleList: document.getElementById('briefing-schedule-list'),
    briefingScheduleCount: document.getElementById('briefing-schedule-count'),
    briefingEmailsList: document.getElementById('briefing-emails-list'),
    briefingEmailsCount: document.getElementById('briefing-emails-count'),
    briefingUpdatedAt: document.getElementById('briefing-updated-at'),

    hudToast: document.getElementById('hud-toast'),
  };

  /* ------------------------------------------------------------------------
     1. ARC REACTOR GEOMETRY
     ------------------------------------------------------------------------ */
  function buildReactorGeometry() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const cx = 210;
    const cy = 210;

    for (let i = 0; i < 72; i++) {
      const angle = (i * 5 * Math.PI) / 180;
      const isMajor = i % 6 === 0;
      const rInner = isMajor ? 168 : 173;
      const rOuter = 180;
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', (cx + Math.cos(angle) * rInner).toFixed(2));
      line.setAttribute('y1', (cy + Math.sin(angle) * rInner).toFixed(2));
      line.setAttribute('x2', (cx + Math.cos(angle) * rOuter).toFixed(2));
      line.setAttribute('y2', (cy + Math.sin(angle) * rOuter).toFixed(2));
      line.setAttribute('class', isMajor ? 'ring-accent' : 'ring-accent-dim');
      line.setAttribute('stroke-width', isMajor ? '1.8' : '0.9');
      line.setAttribute('opacity', isMajor ? '0.9' : '0.45');
      el.reactorTickRing.appendChild(line);
    }

    for (let i = 0; i < 10; i++) {
      const deg = i * 36;
      const group = document.createElementNS(svgNS, 'g');
      group.setAttribute('transform', `rotate(${deg} ${cx} ${cy})`);

      const coil = document.createElementNS(svgNS, 'rect');
      coil.setAttribute('x', String(cx - 10));
      coil.setAttribute('y', String(cy - 139));
      coil.setAttribute('width', '20');
      coil.setAttribute('height', '22');
      coil.setAttribute('rx', '3');
      coil.setAttribute('class', 'coil-segment');
      group.appendChild(coil);

      const dot = document.createElementNS(svgNS, 'rect');
      dot.setAttribute('x', String(cx - 5));
      dot.setAttribute('y', String(cy - 133));
      dot.setAttribute('width', '10');
      dot.setAttribute('height', '10');
      dot.setAttribute('rx', '1.5');
      dot.setAttribute('class', 'coil-glow-dot');
      group.appendChild(dot);

      el.reactorCoilRing.appendChild(group);
    }
  }

  /* ------------------------------------------------------------------------
     2. MOBILE TAB NAVIGATION & SETTINGS DRAWER
     ------------------------------------------------------------------------ */
  function switchTab(target) {
    state.activeTab = target;
    el.navTabs.forEach((btn) => {
      const active = btn.dataset.target === target;
      btn.classList.toggle('active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    el.hudViews.forEach((view) => {
      view.classList.toggle('active', view.dataset.view === target);
    });
    if (window.innerWidth < 980) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function updateEndpointIndicators() {
    const hasBriefing = Boolean(state.settings.briefingUrl);
    const hasTts = Boolean(state.settings.ttsUrl);
    el.connectionPill.textContent = hasBriefing ? 'API' : 'LOCAL';
    el.ttsEngineLabel.textContent = hasTts ? 'TTS: CUSTOM HTTPS ENDPOINT' : 'TTS: BROWSER SPEECH';
    if (!hasBriefing) {
      el.briefingSourceBadge.textContent = 'LOCAL';
      el.briefingSourceBadge.className = 'state-badge';
    }
  }

  function validateEndpointUrl(value) {
    if (!value) return { ok: true, url: '' };
    try {
      const parsed = new URL(value);
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && isLocal)) {
        return { ok: true, url: parsed.toString() };
      }
      return { ok: false, error: 'Use https:// for remote backends (or http://localhost for local testing).' };
    } catch {
      return { ok: false, error: 'Please enter a valid URL starting with https://' };
    }
  }

  function openSettings() {
    el.briefingUrlInput.value = state.settings.briefingUrl;
    el.ttsUrlInput.value = state.settings.ttsUrl;
    el.settingsWarning.classList.add('hidden');
    el.settingsBackdrop.classList.remove('hidden');
    el.settingsDrawer.classList.remove('hidden');
  }

  function closeSettings() {
    el.settingsBackdrop.classList.add('hidden');
    el.settingsDrawer.classList.add('hidden');
  }

  function saveSettingsFromForm(event) {
    event.preventDefault();
    const bVal = validateEndpointUrl(el.briefingUrlInput.value.trim());
    const tVal = validateEndpointUrl(el.ttsUrlInput.value.trim());

    if (!bVal.ok || !tVal.ok) {
      el.settingsWarning.textContent = bVal.error || tVal.error;
      el.settingsWarning.classList.remove('hidden');
      return;
    }

    state.settings = { briefingUrl: bVal.url, ttsUrl: tVal.url };
    localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(state.settings));
    updateEndpointIndicators();
    closeSettings();
    showToast('Settings saved locally');
  }

  function resetSettings() {
    state.settings = { briefingUrl: '', ttsUrl: '' };
    localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(state.settings));
    el.briefingUrlInput.value = '';
    el.ttsUrlInput.value = '';
    el.settingsWarning.classList.add('hidden');
    updateEndpointIndicators();
    showToast('Reset to local offline mode');
  }

  /* ------------------------------------------------------------------------
     3. SERVICE WORKER & PWA INSTALL PROMPT
     ------------------------------------------------------------------------ */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      el.swStatusPill.textContent = 'ONLINE ONLY';
      return;
    }
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => {
        el.swStatusPill.textContent = navigator.onLine ? 'OFFLINE READY' : 'OFFLINE MODE';
      })
      .catch(() => {
        el.swStatusPill.textContent = navigator.onLine ? 'WEB MODE' : 'OFFLINE';
      });

    window.addEventListener('online', () => {
      el.swStatusPill.textContent = 'OFFLINE READY';
      showToast('Back online');
    });
    window.addEventListener('offline', () => {
      el.swStatusPill.textContent = 'OFFLINE MODE';
      showToast('Offline — cached HUD active');
    });
  }

  function setupInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      el.installPwaBtn.classList.remove('hidden');
      el.installStatusText.textContent = 'Ready to install J.A.R.V.I.S. onto your Android home screen.';
    });

    el.installPwaBtn.addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      const choice = await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      el.installPwaBtn.classList.add('hidden');
      if (choice.outcome === 'accepted') {
        el.installStatusText.textContent = 'Installed to home screen!';
        showToast('App installed');
      }
    });

    window.addEventListener('appinstalled', () => {
      el.installPwaBtn.classList.add('hidden');
      el.installStatusText.textContent = 'J.A.R.V.I.S. is installed on your device.';
    });
  }

  /* ------------------------------------------------------------------------
     4. AUDIO FEEDBACK, SPEECH SYNTHESIS & OPTIONAL CUSTOM HTTPS TTS
     ------------------------------------------------------------------------ */
  let audioCtx = null;

  function playTone(freq = 660, duration = 0.08, type = 'sine', volume = 0.04) {
    if (state.audioMuted) return;
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioCtx) audioCtx = new AudioContextClass();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore
    }
  }

  function playChimeSequence(notes) {
    notes.forEach(([freq, delay, dur]) => setTimeout(() => playTone(freq, dur, 'sine', 0.045), delay));
  }

  function showToast(message) {
    el.hudToast.textContent = message;
    el.hudToast.classList.add('visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => el.hudToast.classList.remove('visible'), 2600);
  }

  function updateVoiceVisuals() {
    el.body.classList.toggle('jarvis-speaking', state.isSpeaking);
    el.micCommandBtn.classList.toggle('listening', state.voice.isListening && !state.isSpeaking);
    el.micCommandBtn.setAttribute('aria-pressed', String(state.voice.userRequestedListen));
    el.voiceWaveform.classList.toggle('speaking', state.isSpeaking);
    el.voiceWaveform.classList.toggle('active', state.voice.isListening && !state.isSpeaking);

    el.micStatePill.classList.remove('badge-speaking');
    if (state.isSpeaking) {
      el.micStatePill.textContent = 'SPEAKING';
      el.micStatePill.classList.add('badge-speaking');
      el.micHint.textContent = 'Jarvis speaking...';
    } else if (state.voice.isListening) {
      el.micStatePill.textContent = `LISTEN · ${state.voice.lang === 'hi-IN' ? 'HI' : 'EN'}`;
      el.micHint.textContent =
        state.voice.lang === 'hi-IN' ? 'सुन रहा हूँ... कमांड बोलें' : 'Listening... speak now';
    } else {
      el.micStatePill.textContent = 'IDLE';
      el.micHint.textContent = state.voice.supported
        ? `Tap mic & speak (${state.voice.lang === 'hi-IN' ? 'HI' : 'EN'})`
        : 'Use quick chips below (Speech API unavailable)';
    }
  }

  function setSpeakingState(speaking) {
    state.isSpeaking = speaking;
    if (speaking && state.voice.isListening && state.voice.recognition) {
      state.voice.resumeAfterSpeak = state.voice.userRequestedListen && state.voice.autoRestart;
      try {
        state.voice.recognition.stop();
      } catch {
        // Ignore
      }
    }
    updateVoiceVisuals();
    if (!speaking && state.voice.resumeAfterSpeak) {
      state.voice.resumeAfterSpeak = false;
      scheduleSafeRestart();
    }
  }

  function stopSpeaking() {
    if (state.activeAudioEl) {
      state.activeAudioEl.pause();
      state.activeAudioEl = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
    setSpeakingState(false);
  }

  function speakWithBrowser(text) {
    if (!('speechSynthesis' in window)) {
      setSpeakingState(false);
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      const isHindi = state.voice.lang === 'hi-IN';

      const preferred = isHindi
        ? voices.find((v) => /hi-IN/i.test(v.lang)) || voices.find((v) => /^hi/i.test(v.lang))
        : voices.find((v) => /en-GB/i.test(v.lang) && /male|daniel|george|oliver/i.test(v.name)) ||
          voices.find((v) => /en-GB/i.test(v.lang)) ||
          voices.find((v) => /^en/i.test(v.lang));

      if (preferred) utterance.voice = preferred;
      utterance.lang = isHindi ? 'hi-IN' : 'en-US';
      utterance.rate = 1.02;
      utterance.pitch = 0.96;

      utterance.onstart = () => setSpeakingState(true);
      utterance.onend = () => setSpeakingState(false);
      utterance.onerror = () => setSpeakingState(false);

      setSpeakingState(true);
      window.speechSynthesis.speak(utterance);

      setTimeout(() => {
        if (state.isSpeaking && !window.speechSynthesis.speaking) setSpeakingState(false);
      }, 1800);
    } catch {
      setSpeakingState(false);
    }
  }

  async function speak(text) {
    el.assistantReply.textContent = text;
    if (state.audioMuted) return;

    stopSpeaking();

    if (state.settings.ttsUrl) {
      try {
        const res = await fetch(state.settings.ttsUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, lang: state.voice.lang }),
        });
        if (res.ok) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          state.activeAudioEl = audio;
          setSpeakingState(true);
          audio.onended = () => {
            URL.revokeObjectURL(url);
            state.activeAudioEl = null;
            setSpeakingState(false);
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            state.activeAudioEl = null;
            speakWithBrowser(text);
          };
          await audio.play();
          return;
        }
      } catch {
        // Fallback smoothly to browser speechSynthesis
      }
    }

    speakWithBrowser(text);
  }

  /* ------------------------------------------------------------------------
     5. OPTIONAL HTTPS BRIEFING SYNC (Sample fallback by default)
     ------------------------------------------------------------------------ */
  function renderBriefingList(listEl, countEl, items, emptyText) {
    listEl.innerHTML = '';
    const arr = Array.isArray(items) ? items : [];
    countEl.textContent = String(arr.length);
    if (arr.length === 0) {
      const li = document.createElement('li');
      li.className = 'briefing-placeholder';
      li.textContent = emptyText;
      listEl.appendChild(li);
      return;
    }
    const frag = document.createDocumentFragment();
    arr.forEach((item) => {
      const li = document.createElement('li');
      li.textContent = String(item);
      frag.appendChild(li);
    });
    listEl.appendChild(frag);
  }

  function applyBriefingData(data, badgeLabel, badgeClass, noticeText) {
    renderBriefingList(el.briefingPrioritiesList, el.briefingPrioritiesCount, data.priorities, 'No priorities.');
    renderBriefingList(el.briefingScheduleList, el.briefingScheduleCount, data.schedule, 'No events today.');
    renderBriefingList(el.briefingEmailsList, el.briefingEmailsCount, data.emails, 'No unread emails.');
    el.briefingNextAction.textContent = data.next_action || 'No next action specified.';
    el.briefingSourceBadge.textContent = badgeLabel;
    el.briefingSourceBadge.className = `state-badge ${badgeClass}`;

    const timeStr = new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    el.briefingUpdatedAt.textContent = `Updated ${timeStr}`;

    if (noticeText) {
      el.briefingErrorText.textContent = noticeText;
      el.briefingErrorBanner.classList.remove('hidden');
    } else {
      el.briefingErrorBanner.classList.add('hidden');
    }
  }

  async function syncBriefing(options = { openTab: false, speakSummary: false }) {
    if (state.isSyncingBriefing) return;
    if (options.openTab) switchTab('sync');

    if (!state.settings.briefingUrl) {
      applyBriefingData(
        SAMPLE_BRIEFING,
        'Sample Data',
        'badge-sample',
        'No HTTPS Briefing API URL configured yet. Open Settings (⚙) to attach a backend.'
      );
      showToast('Showing offline Sample Data');
      if (options.speakSummary) {
        speak('No backend URL configured. Showing offline sample briefing.');
      }
      return;
    }

    state.isSyncingBriefing = true;
    el.syncAppsBtn.disabled = true;
    el.syncAppsBtn.classList.add('syncing');
    el.syncAppsLabel.textContent = 'SYNCING...';

    try {
      const res = await fetch(state.settings.briefingUrl, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.ok !== false) {
        applyBriefingData(data, 'LIVE', 'badge-live', '');
        showToast('Briefing synced');
        if (options.speakSummary) speak(`Briefing updated. Next action: ${data.next_action}`);
      } else {
        applyBriefingData(
          data.priorities ? data : SAMPLE_BRIEFING,
          data.label || 'Sample Data',
          'badge-sample',
          data.error || `Backend returned HTTP ${res.status}. Showing Sample Data.`
        );
        showToast('Backend returned fallback data');
      }
    } catch {
      applyBriefingData(
        SAMPLE_BRIEFING,
        'Sample Data',
        'badge-sample',
        'Could not reach configured Briefing API URL (check HTTPS & CORS). Showing Sample Data.'
      );
      showToast('Endpoint unreachable — Sample Data');
    } finally {
      state.isSyncingBriefing = false;
      el.syncAppsBtn.disabled = false;
      el.syncAppsBtn.classList.remove('syncing');
      el.syncAppsLabel.textContent = 'SYNC APPS';
    }
  }

  /* ------------------------------------------------------------------------
     6. STATUS TOGGLE, CLOCK, TASKS, POMODORO
     ------------------------------------------------------------------------ */
  function applyStatus(newStatus, options = { notify: false, speakReply: false }) {
    state.status = newStatus === 'standby' ? 'standby' : 'online';
    el.body.setAttribute('data-status', state.status);
    localStorage.setItem(STORAGE_KEY_STATUS, state.status);
    const isOnline = state.status === 'online';
    el.statusLabel.textContent = isOnline ? 'ONLINE' : 'STANDBY';
    el.statusToggleBtn.setAttribute('aria-pressed', String(isOnline));
    el.coreModeLabel.textContent = isOnline ? 'ACTIVE CORE' : 'LOW POWER IDLE';
    el.telemetryOutput.textContent = isOnline ? '98.4%' : '18.2%';
    el.telemetryPulse.textContent = isOnline ? '2.4s' : '5.4s';

    if (options.notify) {
      showToast(isOnline ? 'SYSTEM ONLINE' : 'STANDBY MODE');
      playChimeSequence(isOnline ? [[520, 0, 0.08], [780, 90, 0.14]] : [[440, 0, 0.1], [310, 100, 0.16]]);
    }
    if (options.speakReply) {
      const msg =
        state.voice.lang === 'hi-IN'
          ? isOnline ? 'सिस्टम ऑनलाइन है।' : 'स्टैंडबाय मोड चालू है।'
          : isOnline ? 'System online.' : 'Entering standby mode.';
      speak(msg);
    }
  }

  function toggleStatus() {
    applyStatus(state.status === 'online' ? 'standby' : 'online', { notify: true, speakReply: false });
  }

  function updateClock() {
    const now = new Date();
    const h24 = now.getHours();
    const m = String(now.getMinutes()).padStart(2, '0');
    const s = String(now.getSeconds()).padStart(2, '0');

    if (state.clock24h) {
      el.liveClock.textContent = `${String(h24).padStart(2, '0')}:${m}:${s}`;
      el.clockAmpm.textContent = '';
      el.clockFormatBtn.textContent = '24H';
    } else {
      el.liveClock.textContent = `${String(h24 % 12 || 12).padStart(2, '0')}:${m}:${s}`;
      el.clockAmpm.textContent = h24 >= 12 ? 'PM' : 'AM';
      el.clockFormatBtn.textContent = '12H';
    }
    el.liveDate.textContent = now
      .toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: '2-digit' })
      .toUpperCase();
  }

  function formatSpokenTime() {
    return new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  function cryptoId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    return `t-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  }

  function loadTasks() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TASKS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          state.tasks = parsed;
          return;
        }
      }
      if (!localStorage.getItem(STORAGE_KEY_INIT)) {
        state.tasks = [
          { id: cryptoId(), text: 'Record intro & hook for next YouTube video', category: 'YouTube', completed: false },
          { id: cryptoId(), text: 'Review DSA & study notes (45 min)', category: 'Study', completed: false },
          { id: cryptoId(), text: 'Outline thumbnail concept & chapters', category: 'YouTube', completed: true },
        ];
        localStorage.setItem(STORAGE_KEY_INIT, 'true');
        saveTasks();
      }
    } catch {
      state.tasks = [];
    }
  }

  function saveTasks() {
    try {
      localStorage.setItem(STORAGE_KEY_TASKS, JSON.stringify(state.tasks));
    } catch {
      showToast('Storage full or unavailable');
    }
  }

  function renderTasks() {
    const total = state.tasks.length;
    const completed = state.tasks.filter((t) => t.completed).length;
    el.tasksCounterBadge.textContent = `${completed}/${total} DONE`;
    el.telemetryTasks.textContent = `${completed}/${total}`;
    el.tasksProgressBar.style.width = `${total === 0 ? 0 : Math.round((completed / total) * 100)}%`;

    const visible =
      state.activeFilter === 'All'
        ? state.tasks
        : state.tasks.filter((t) => t.category === state.activeFilter);

    el.taskList.innerHTML = '';
    if (visible.length === 0) {
      el.taskEmptyState.classList.remove('hidden');
      return;
    }
    el.taskEmptyState.classList.add('hidden');

    const frag = document.createDocumentFragment();
    visible.forEach((task) => {
      const li = document.createElement('li');
      li.className = `task-item${task.completed ? ' completed' : ''}`;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'task-checkbox';
      cb.checked = task.completed;
      cb.setAttribute('aria-label', `Mark "${task.text}" complete`);
      cb.addEventListener('change', () => {
        task.completed = !task.completed;
        saveTasks();
        renderTasks();
        playTone(task.completed ? 880 : 480, 0.06, 'sine', 0.03);
      });

      const content = document.createElement('div');
      content.className = 'task-content';
      const txt = document.createElement('p');
      txt.className = 'task-text';
      txt.textContent = task.text;
      const meta = document.createElement('div');
      meta.className = 'task-meta-row';
      const badge = document.createElement('span');
      badge.className = 'cat-badge';
      badge.dataset.cat = task.category;
      badge.textContent = task.category;
      meta.appendChild(badge);
      content.appendChild(txt);
      content.appendChild(meta);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'task-delete-btn';
      del.setAttribute('aria-label', `Delete "${task.text}"`);
      del.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`;
      del.addEventListener('click', () => {
        state.tasks = state.tasks.filter((t) => t.id !== task.id);
        saveTasks();
        renderTasks();
        playTone(320, 0.06, 'triangle', 0.025);
      });

      li.appendChild(cb);
      li.appendChild(content);
      li.appendChild(del);
      frag.appendChild(li);
    });
    el.taskList.appendChild(frag);
  }

  function addTask(text, category) {
    const clean = text.trim();
    if (!clean) return;
    state.tasks.unshift({ id: cryptoId(), text: clean, category: category || 'General', completed: false });
    saveTasks();
    renderTasks();
    playTone(720, 0.06, 'triangle', 0.03);
    showToast(`Added to ${category}`);
  }

  function clearCompleted() {
    const before = state.tasks.length;
    state.tasks = state.tasks.filter((t) => !t.completed);
    if (state.tasks.length === before) return showToast('No completed tasks');
    saveTasks();
    renderTasks();
    showToast('Cleared done tasks');
  }

  function updateTimerUI() {
    const total = state.timer.modeMinutes * 60;
    const mins = String(Math.floor(state.timer.remainingSeconds / 60)).padStart(2, '0');
    const secs = String(state.timer.remainingSeconds % 60).padStart(2, '0');
    el.timerDisplay.textContent = `${mins}:${secs}`;
    const offset = TIMER_CIRCUMFERENCE * (1 - state.timer.remainingSeconds / total);
    el.timerProgressCircle.style.strokeDasharray = String(TIMER_CIRCUMFERENCE);
    el.timerProgressCircle.style.strokeDashoffset = String(offset);
    el.timerToggleBtn.textContent = state.timer.running ? 'PAUSE' : 'START';
    el.timerPhaseLabel.textContent = state.timer.modeMinutes === 25 ? 'FOCUS' : 'BREAK';
  }

  function setTimerMode(minutes) {
    pauseTimer();
    state.timer.modeMinutes = minutes;
    state.timer.remainingSeconds = minutes * 60;
    el.modeFocusBtn.classList.toggle('active', minutes === 25);
    el.modeBreakBtn.classList.toggle('active', minutes === 5);
    updateTimerUI();
  }

  function pauseTimer() {
    state.timer.running = false;
    if (state.timer.intervalId) {
      clearInterval(state.timer.intervalId);
      state.timer.intervalId = null;
    }
    updateTimerUI();
  }

  function toggleTimer() {
    if (state.timer.running) {
      pauseTimer();
      playTone(420, 0.06, 'sine', 0.03);
      return;
    }
    if (state.timer.remainingSeconds <= 0) state.timer.remainingSeconds = state.timer.modeMinutes * 60;
    state.timer.running = true;
    playTone(640, 0.06, 'sine', 0.035);
    updateTimerUI();

    state.timer.intervalId = setInterval(() => {
      state.timer.remainingSeconds -= 1;
      if (state.timer.remainingSeconds <= 0) {
        state.timer.remainingSeconds = 0;
        pauseTimer();
        playChimeSequence([[587, 0, 0.12], [784, 140, 0.14], [1046, 300, 0.28]]);
        speak(
          state.timer.modeMinutes === 25
            ? 'Focus session complete. Great work.'
            : 'Break complete. Ready to resume.'
        );
        showToast(state.timer.modeMinutes === 25 ? 'FOCUS COMPLETE!' : 'BREAK COMPLETE!');
        return;
      }
      updateTimerUI();
    }, 1000);
  }

  function resetTimer() {
    pauseTimer();
    state.timer.remainingSeconds = state.timer.modeMinutes * 60;
    updateTimerUI();
  }

  /* ------------------------------------------------------------------------
     7. WEB SPEECH API (EN/HI + SAFE AUTO-RESTART)
     ------------------------------------------------------------------------ */
  function setLanguage(lang) {
    state.voice.lang = lang === 'hi-IN' ? 'hi-IN' : 'en-US';
    localStorage.setItem(STORAGE_KEY_LANG, state.voice.lang);
    const isHindi = state.voice.lang === 'hi-IN';
    el.langEnBtn.classList.toggle('active', !isHindi);
    el.langEnBtn.setAttribute('aria-pressed', String(!isHindi));
    el.langHiBtn.classList.toggle('active', isHindi);
    el.langHiBtn.setAttribute('aria-pressed', String(isHindi));
    if (state.voice.recognition) {
      state.voice.recognition.lang = state.voice.lang;
      if (state.voice.isListening) {
        try {
          state.voice.recognition.stop();
        } catch {
          // Ignore
        }
      }
    }
    updateVoiceVisuals();
    showToast(`Voice: ${isHindi ? 'Hindi (hi-IN)' : 'English (en-US)'}`);
  }

  function handleCommand(raw) {
    const n = raw.toLowerCase().trim().replace(/[.?!,।]/g, '');
    el.transcriptText.textContent = `"${raw.trim()}"`;

    if (n.includes('time') || n.includes('समय') || n.includes('कितने बजे') || n.includes('samay')) {
      const t = formatSpokenTime();
      speak(state.voice.lang === 'hi-IN' ? `अभी समय ${t} हुआ है।` : `The current time is ${t}.`);
      showToast(`TIME: ${t}`);
      return;
    }

    if (n.includes('task') || n.includes('टास्क') || n.includes('काम')) {
      switchTab('tasks');
      const pending = state.tasks.filter((t) => !t.completed);
      el.tasksPanel.classList.add('panel-highlight');
      setTimeout(() => el.tasksPanel.classList.remove('panel-highlight'), 2200);
      if (pending.length === 0) {
        speak(state.voice.lang === 'hi-IN' ? 'सभी टास्क पूरे हैं।' : "All of today's tasks are complete.");
      } else {
        const preview = pending.slice(0, 3).map((t) => t.text).join('. ');
        speak(
          state.voice.lang === 'hi-IN'
            ? `आपके ${pending.length} टास्क बाकी हैं। ${preview}.`
            : `You have ${pending.length} pending tasks. ${preview}.`
        );
      }
      return;
    }

    if (n.includes('standby') || n.includes('स्टैंडबाय')) {
      applyStatus('standby', { notify: true, speakReply: true });
      return;
    }

    if (n.includes('online') || n.includes('ऑनलाइन')) {
      applyStatus('online', { notify: true, speakReply: true });
      return;
    }

    if (n.includes('sync') || n.includes('briefing') || n.includes('ब्रीफिंग')) {
      syncBriefing({ openTab: true, speakSummary: true });
      return;
    }

    speak(
      state.voice.lang === 'hi-IN'
        ? `कमांड समझ नहीं आया: ${raw}`
        : `Command not recognized: ${raw}. Try time, tasks, standby, online, or sync apps.`
    );
  }

  function scheduleSafeRestart() {
    clearTimeout(state.voice.restartTimer);
    if (!state.voice.supported || !state.voice.recognition) return;
    if (!state.voice.autoRestart || !state.voice.userRequestedListen || state.isSpeaking) return;
    if (state.voice.consecutiveErrors >= MAX_CONSECUTIVE_RESTARTS) {
      state.voice.userRequestedListen = false;
      updateVoiceVisuals();
      showToast('Mic paused after repeated errors');
      return;
    }
    state.voice.restartTimer = setTimeout(() => {
      if (!state.voice.userRequestedListen || state.isSpeaking || state.voice.isListening) return;
      try {
        state.voice.recognition.lang = state.voice.lang;
        state.voice.recognition.start();
      } catch {
        // Ignore
      }
    }, RESTART_COOLDOWN_MS);
  }

  function initSpeech() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      state.voice.supported = false;
      updateVoiceVisuals();
      return;
    }
    state.voice.supported = true;
    const rec = new SpeechRec();
    rec.lang = state.voice.lang;
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = '';

    rec.addEventListener('start', () => {
      finalText = '';
      state.voice.isListening = true;
      updateVoiceVisuals();
      playTone(860, 0.06, 'sine', 0.03);
    });
    rec.addEventListener('result', (event) => {
      state.voice.consecutiveErrors = 0;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) finalText += event.results[i][0].transcript;
        else interim += event.results[i][0].transcript;
      }
      el.transcriptText.textContent = interim || finalText || '...';
    });
    rec.addEventListener('error', (event) => {
      state.voice.isListening = false;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        state.voice.userRequestedListen = false;
        clearTimeout(state.voice.restartTimer);
        el.assistantReply.textContent = 'Microphone blocked. Open this app over HTTPS and allow mic permission.';
        showToast('Mic permission denied');
      } else if (event.error === 'no-speech') {
        state.voice.consecutiveErrors += 1;
      } else if (event.error !== 'aborted') {
        state.voice.consecutiveErrors += 1;
      }
      updateVoiceVisuals();
    });
    rec.addEventListener('end', () => {
      state.voice.isListening = false;
      updateVoiceVisuals();
      if (finalText.trim()) {
        state.voice.consecutiveErrors = 0;
        handleCommand(finalText);
        return;
      }
      if (state.voice.userRequestedListen && state.voice.autoRestart && !state.isSpeaking) {
        scheduleSafeRestart();
      } else if (!state.voice.autoRestart && !state.isSpeaking) {
        state.voice.userRequestedListen = false;
        updateVoiceVisuals();
      }
    });
    state.voice.recognition = rec;
    updateVoiceVisuals();
  }

  function toggleListening() {
    if (!state.voice.supported || !state.voice.recognition) {
      showToast('Use Chrome on Android over HTTPS for mic');
      return;
    }
    if (state.voice.userRequestedListen || state.voice.isListening) {
      state.voice.userRequestedListen = false;
      state.voice.resumeAfterSpeak = false;
      clearTimeout(state.voice.restartTimer);
      try {
        state.voice.recognition.stop();
      } catch {
        // Ignore
      }
      updateVoiceVisuals();
    } else {
      state.voice.userRequestedListen = true;
      state.voice.consecutiveErrors = 0;
      stopSpeaking();
      try {
        state.voice.recognition.lang = state.voice.lang;
        state.voice.recognition.start();
      } catch {
        // Ignore
      }
    }
  }

  /* ------------------------------------------------------------------------
     8. BINDINGS & INIT
     ------------------------------------------------------------------------ */
  function bindEvents() {
    el.navTabs.forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.target)));
    el.statusToggleBtn.addEventListener('click', toggleStatus);
    el.reactorCoreBtn.addEventListener('click', toggleStatus);
    el.clockFormatBtn.addEventListener('click', () => {
      state.clock24h = !state.clock24h;
      localStorage.setItem(STORAGE_KEY_CLOCK_24H, String(state.clock24h));
      updateClock();
    });
    el.voiceMuteBtn.addEventListener('click', () => {
      state.audioMuted = !state.audioMuted;
      el.voiceMuteBtn.setAttribute('aria-pressed', String(state.audioMuted));
      el.audioOnIcon.classList.toggle('hidden', state.audioMuted);
      el.audioOffIcon.classList.toggle('hidden', !state.audioMuted);
      if (state.audioMuted) stopSpeaking();
    });

    el.openSettingsBtn.addEventListener('click', openSettings);
    el.syncSettingsShortcut.addEventListener('click', openSettings);
    el.closeSettingsBtn.addEventListener('click', closeSettings);
    el.settingsBackdrop.addEventListener('click', closeSettings);
    el.settingsForm.addEventListener('submit', saveSettingsFromForm);
    el.resetSettingsBtn.addEventListener('click', resetSettings);

    el.langEnBtn.addEventListener('click', () => setLanguage('en-US'));
    el.langHiBtn.addEventListener('click', () => setLanguage('hi-IN'));
    el.autoRestartBtn.addEventListener('click', () => {
      state.voice.autoRestart = !state.voice.autoRestart;
      localStorage.setItem(STORAGE_KEY_AUTO_RESTART, String(state.voice.autoRestart));
      el.autoRestartBtn.classList.toggle('active', state.voice.autoRestart);
      el.autoRestartBtn.setAttribute('aria-pressed', String(state.voice.autoRestart));
      if (!state.voice.autoRestart) clearTimeout(state.voice.restartTimer);
      showToast(`Auto-restart: ${state.voice.autoRestart ? 'ON' : 'OFF'}`);
    });
    el.micCommandBtn.addEventListener('click', toggleListening);
    el.quickCommandChips.forEach((chip) => chip.addEventListener('click', () => handleCommand(chip.dataset.command)));

    el.modeFocusBtn.addEventListener('click', () => setTimerMode(25));
    el.modeBreakBtn.addEventListener('click', () => setTimerMode(5));
    el.timerToggleBtn.addEventListener('click', toggleTimer);
    el.timerResetBtn.addEventListener('click', resetTimer);

    el.taskForm.addEventListener('submit', (e) => {
      e.preventDefault();
      addTask(el.taskInput.value, el.taskCategorySelect.value);
      el.taskInput.value = '';
    });
    el.filterTabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        state.activeFilter = tab.dataset.filter || 'All';
        el.filterTabs.forEach((btn) => {
          const active = btn === tab;
          btn.classList.toggle('active', active);
          btn.setAttribute('aria-selected', String(active));
        });
        renderTasks();
      });
    });
    el.clearCompletedBtn.addEventListener('click', clearCompleted);

    el.syncAppsBtn.addEventListener('click', () => syncBriefing({ openTab: false, speakSummary: false }));
  }

  function init() {
    buildReactorGeometry();
    applyStatus(state.status, { notify: false, speakReply: false });
    loadTasks();
    renderTasks();
    updateClock();
    setInterval(updateClock, 1000);
    updateTimerUI();

    el.langEnBtn.classList.toggle('active', state.voice.lang === 'en-US');
    el.langEnBtn.setAttribute('aria-pressed', String(state.voice.lang === 'en-US'));
    el.langHiBtn.classList.toggle('active', state.voice.lang === 'hi-IN');
    el.langHiBtn.setAttribute('aria-pressed', String(state.voice.lang === 'hi-IN'));
    el.autoRestartBtn.classList.toggle('active', state.voice.autoRestart);
    el.autoRestartBtn.setAttribute('aria-pressed', String(state.voice.autoRestart));

    updateEndpointIndicators();
    initSpeech();
    registerServiceWorker();
    setupInstallPrompt();
    bindEvents();

    if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
