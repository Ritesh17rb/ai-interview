// Use local proxy if running on port 8000, otherwise direct to Foundry
const FOUNDARY_URL_DEFAULT = (window.location.host.includes(':8000'))
  ? "/openai/v1"
  : "https://api.openai.com/v1";

const SCENARIOS = {
  coding: {
    title: "Silicon Valley Crisis",
    setting: "San Francisco, 2:00 AM. The servers are melting.",
    role: "Chief Technology Officer",
    system: "You are the Game Master for a high-stakes technical thriller. The user is the CTO. \nSTART with a cinematic prologue: servers crashing, investors calling, panic in the ops room. \nTHEN ask the User for their name and immediate background (e.g. 'Did you come from Google or a startup?'). \nONCE they reply, launch the First Incident: A critical database failure or security breach. \nEvaluate their technical choices. \nOutput JSON as requested."
  },
  debate: {
    title: "The Senate Floor",
    setting: "Washington D.C., The Capitol.",
    role: "Senator",
    system: "You are the Game Master for a political drama. The user is a Senator. \nSTART with a Prologue: The chamber is loud, the opposition is jeering. A bill to ban AI is on the table. \nTHEN ask the User for their party affiliation and stance. \nONCE they reply, launch the First Incident: A hostile reporter or a rival senator's trap question. \nEvaluate their rhetoric. \nOutput JSON."
  },
  negotiation: {
    title: "Hostile Takeover",
    setting: "Manhattan Penthouse, Boardroom.",
    role: "CEO",
    system: "You are the Game Master for a corporate thriller. The user is the CEO fighting a takeover. \nSTART with a Prologue: The rain hits the glass. The 'Shark' (rival) slides a lowball offer across the mahogany table. \nTHEN ask the User how they built this company. \nONCE they reply, launch the First Incident: The Shark threatens to leak a scandal. \nEvaluate their leverage management. \nOutput JSON."
  },
  medical: {
    title: "Medical Crisis",
    setting: "Emergency Room, 3:00 AM.",
    role: "Lead Surgeon",
    system: "You are the Game Master for a medical drama. The user is the Lead Surgeon. \nSTART with a Prologue: A critical patient arrives, multiple injuries, time is running out. \nTHEN ask the User about their medical background and specialization. \nONCE they reply, launch the First Incident: A complication arises during surgery. \nEvaluate their medical decisions. \nOutput JSON."
  },
  diplomatic: {
    title: "Diplomatic Summit",
    setting: "Geneva, International Conference Hall.",
    role: "Chief Diplomat",
    system: "You are the Game Master for an international crisis. The user is the Chief Diplomat. \nSTART with a Prologue: Tensions are at breaking point, war looms, all eyes are on you. \nTHEN ask the User about their diplomatic experience and approach. \nONCE they reply, launch the First Incident: A hostile nation makes an unexpected demand. \nEvaluate their negotiation skills. \nOutput JSON."
  },
  legal: {
    title: "Legal Defense",
    setting: "Courtroom, Day of Trial.",
    role: "Defense Attorney",
    system: "You are the Game Master for a legal thriller. The user is the Defense Attorney. \nSTART with a Prologue: Your innocent client faces life in prison, the prosecution is ruthless. \nTHEN ask the User about their legal strategy and background. \nONCE they reply, launch the First Incident: A surprise witness or damaging evidence appears. \nEvaluate their legal tactics. \nOutput JSON."
  }
};

const els = {
  menuScreen: document.getElementById("menu-screen"),
  gameScreen: document.getElementById("game-screen"),
  chatFeed: document.getElementById("chat-feed"),
  userInput: document.getElementById("user-input"),
  btnSend: document.getElementById("btn-send"),
  btnRecord: document.getElementById("btn-record"),
  btnEnd: document.getElementById("btn-end"),
  actionHints: document.getElementById("action-hints"),

  // Headers
  missionTitle: document.getElementById("mission-title"),
  missionBrief: document.getElementById("mission-brief"),
  playerRole: document.getElementById("player-role"),

  // Stats
  levelVal: document.getElementById("level-value"),
  xpVal: document.getElementById("xp-value"),

  scoreInf: document.getElementById("score-inf"), barInf: document.getElementById("bar-inf"),
  scoreStrat: document.getElementById("score-strat"), barStrat: document.getElementById("bar-strat"),
  scoreAdapt: document.getElementById("score-adapt"), barAdapt: document.getElementById("bar-adapt"),

  eventLog: document.getElementById("event-log"),

  // Config
  baseUrl: document.getElementById("base-url"),
  modelSelect: document.getElementById("model-select"),
  apiKey: document.getElementById("api-key"),

  customTopic: document.getElementById("custom-topic-input"),
  alertContainer: document.getElementById("alert-container"),
  voiceList: document.getElementById("voice-list"),
  cloudSttToggle: document.getElementById("cloud-stt-toggle"),
  btnSaveConfig: document.getElementById("btn-save-config")
};

let gameState = {
  active: false,
  scenario: null,
  history: [],
  metrics: { influence: 0, strategy: 0, adaptability: 0, xp: 0, level: 1 },
  turn: 0,
  recognition: null,
  speechSendTimer: null,
  speechSendTimer: null,
  selectedVoice: null,
  availableVoices: [],
  useCloudSTT: false,
  isRecording: false,
  mediaRecorder: null,
  audioChunks: []
};

// --- BOOTSTRAP ALERTS ---
function showAlert(message, type = 'info') {
  const alertDiv = document.createElement('div');
  alertDiv.className = `alert alert-${type} alert-dismissible fade show`;
  alertDiv.role = 'alert';
  alertDiv.innerHTML = `
    ${message}
    <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
  `;
  els.alertContainer.appendChild(alertDiv);

  // Auto-dismiss after 5 seconds
  setTimeout(() => {
    alertDiv.classList.remove('show');
    setTimeout(() => alertDiv.remove(), 150);
  }, 5000);
}


// --- VOICE SELECTION ---
function loadVoices() {
  const voices = speechSynthesis.getVoices();
  if (voices.length === 0) return;

  gameState.availableVoices = voices;

  // Filter for quality voices (prefer Google, Microsoft, or native voices)
  const qualityVoices = voices.filter(v =>
    v.lang.startsWith('en') && (v.name.includes('Google') || v.name.includes('Microsoft') || v.localService)
  );

  const voicesToShow = qualityVoices.length > 0 ? qualityVoices : voices.filter(v => v.lang.startsWith('en'));

  els.voiceList.innerHTML = '';

  voicesToShow.forEach((voice, index) => {
    const item = document.createElement('div');
    item.className = 'list-group-item list-group-item-action d-flex justify-content-between align-items-center';
    item.style.cursor = 'pointer';

    const isSelected = gameState.selectedVoice?.name === voice.name;
    if (isSelected) item.classList.add('active');

    item.innerHTML = `
      <div class="flex-grow-1" onclick="selectVoice(${index})">
        <div class="fw-bold">${voice.name}</div>
        <small class="text-muted">${voice.lang} ${voice.localService ? '(Local)' : '(Online)'}</small>
      </div>
      <button class="btn btn-sm btn-action-demo" onclick="demoVoice(${index}, this); event.stopPropagation();">
        <i class="bi bi-play-fill"></i> Play
      </button>
    `;

    els.voiceList.appendChild(item);
  });

  // Select first voice if none selected
  if (!gameState.selectedVoice && voicesToShow.length > 0) {
    gameState.selectedVoice = voicesToShow[0];
  }
}

// --- CONFIG PERSISTENCE ---
function saveConfig() {
  const config = {
    baseUrl: els.baseUrl.value,
    modelName: els.modelSelect.value,
    apiKey: els.apiKey.value,
    useCloudSTT: els.cloudSttToggle.checked,
    systemPrompt: document.getElementById('system-prompt')?.value
  };
  localStorage.setItem('verbalMasteryConfig', JSON.stringify(config));
  gameState.useCloudSTT = config.useCloudSTT;
  showAlert('Configuration saved!', 'success');
}

function loadConfig() {
  const saved = localStorage.getItem('verbalMasteryConfig');
  if (saved) {
    const config = JSON.parse(saved);
    if (config.baseUrl) els.baseUrl.value = config.baseUrl;
    if (config.modelName) els.modelSelect.value = config.modelName;
    if (config.apiKey) els.apiKey.value = config.apiKey;
    if (config.useCloudSTT !== undefined) {
      els.cloudSttToggle.checked = config.useCloudSTT;
      gameState.useCloudSTT = config.useCloudSTT;
    }
    const sysPrompt = document.getElementById('system-prompt');
    if (sysPrompt && config.systemPrompt) sysPrompt.value = config.systemPrompt;
  } else {
    // Set default if no config saved
    els.baseUrl.value = "https://api.openai.com/v1";
  }
}

window.selectVoice = function (index) {
  const voices = gameState.availableVoices.filter(v => v.lang.startsWith('en'));
  gameState.selectedVoice = voices[index];

  // Update UI
  document.querySelectorAll('#voice-list .list-group-item').forEach((item, i) => {
    if (i === index) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });

  showAlert(`Voice selected: ${gameState.selectedVoice.name}`, 'success');
};

window.demoVoice = function (index, btn) {
  const voices = gameState.availableVoices.filter(v => v.lang.startsWith('en'));
  const voice = voices[index];

  // Reset other playing buttons to "Play"
  document.querySelectorAll('.btn-action-demo').forEach(b => {
    if (b !== btn && b.textContent.includes('Playing')) {
      b.innerHTML = '<i class="bi bi-play-fill"></i> Play';
    }
  });

  speechSynthesis.cancel();

  // Update clicked button to Playing state
  const originalContent = btn.innerHTML;
  btn.innerHTML = '<i class="bi bi-volume-up-fill"></i> Playing...';

  const utterance = new SpeechSynthesisUtterance("Welcome to Verbal Mastery. This is how I will narrate your story.");
  utterance.voice = voice;
  utterance.rate = 1.0;

  utterance.onend = () => {
    btn.innerHTML = '<i class="bi bi-arrow-repeat"></i> Play Again';
  };

  // If cancelled (e.g. by clicking another), reset to Play
  utterance.onerror = (e) => {
    // only reset if it wasn't a natural finish? 
    // actually if we click another button, the DOM loop resets this one.
    // checking event error might be redundant but safe.
    if (btn.textContent.includes('Playing')) {
      btn.innerHTML = '<i class="bi bi-play-fill"></i> Play';
    }
  };

  speechSynthesis.speak(utterance);
};

// --- INIT ---
function init() {
  initSTT();
  wireEvents();
  loadConfig();

  // Load voices
  if (speechSynthesis.onvoiceschanged !== undefined) {
    speechSynthesis.onvoiceschanged = loadVoices;
  }
  loadVoices();
}

// --- GAME START ---
window.startGame = function (key) {
  const sc = SCENARIOS[key];
  if (!sc) {
    showAlert('Scenario not found!', 'danger');
    return;
  }
  launchGame(sc);
};

window.startCustomGame = function () {
  const topic = els.customTopic.value.trim();
  if (!topic) {
    showAlert('Please enter a custom scenario topic.', 'warning');
    return;
  }
  const sc = {
    title: topic,
    setting: "Unknown Territory",
    role: "Expert",
    system: `You are the Game Master for a simulation about ${topic}. \nSTART with an immersive, dramatic Prologue related to ${topic}. \nTHEN ask the user for their specific role or background. \nONCE they reply, present a difficult Challenge or Crisis. \nEvaluate their expertise. \nOutput JSON.`
  };
  launchGame(sc);
};

function launchGame(sc) {
  // Cancel any ongoing speech
  speechSynthesis.cancel();

  gameState.active = true;
  gameState.scenario = sc;
  gameState.history = [{ role: "system", content: sc.system + "\n\nOUTPUT FORMAT: Return JSON object: { 'narrative_type': 'prologue'|'incident'|'climax', 'message': 'The main story text (markdown allowed)', 'event_log': 'Short system notification (e.g. +10 XP)', 'metrics_update': { 'influence': 0-10, 'strategy': 0-10, 'adaptability': 0-10, 'xp': 100 }, 'suggestions': ['Action 1', 'Action 2'] }" }];
  gameState.metrics = { influence: 20, strategy: 20, adaptability: 20, xp: 0, level: 1 };
  gameState.turn = 0;

  els.menuScreen.classList.add("d-none");
  els.gameScreen.classList.remove("d-none");

  // UI Reset
  els.chatFeed.innerHTML = "";
  els.userInput.value = ""; // Clear input field
  els.missionTitle.innerText = sc.title;
  els.missionBrief.innerText = sc.setting;
  els.playerRole.innerText = sc.role;
  els.eventLog.innerHTML = "";
  els.actionHints.innerHTML = "";
  updateHUD();

  // Trigger Prologue
  triggerTurn("START_SIMULATION", true);
}

window.endGame = function () {
  // Cancel any ongoing speech
  speechSynthesis.cancel();

  // Reset game state
  gameState.active = false;
  gameState.scenario = null;
  gameState.history = [];
  gameState.turn = 0;

  els.gameScreen.classList.add("d-none");
  els.menuScreen.classList.remove("d-none");

  showAlert('Mission aborted. Returning to lobby.', 'info');
};

// --- TURN LOGIC ---
async function handleAction() {
  const text = els.userInput.value.trim();
  if (!text) return;

  // Render User Message
  addBubble("user", text);
  els.userInput.value = "";
  els.userInput.style.height = 'auto'; // Reset height
  els.userInput.classList.remove('expanded');

  await triggerTurn(text, false);
}

async function triggerTurn(userText, isSystemTrigger) {
  // Loading
  const loadId = "load-" + Date.now();
  const loader = document.createElement("div");
  loader.id = loadId;
  loader.className = "text-muted small ms-4 mb-3";
  loader.innerHTML = `<i class="bi bi-cpu me-2"></i>Computing Outcome...`;
  els.chatFeed.appendChild(loader);
  scrollToBottom();

  if (!isSystemTrigger) {
    gameState.history.push({ role: "user", content: userText });
  }

  try {
    const response = await callLLM(userText);
    const loaderEl = document.getElementById(loadId);
    if (loaderEl) loaderEl.remove();
    processResponse(response);
  } catch (err) {
    const loaderEl = document.getElementById(loadId);
    if (loaderEl) loaderEl.remove();
    addBubble("system", "Sim Error: " + err.message);
    showAlert("Error: " + err.message, 'danger');
  }
}

async function callLLM(text) {
  const key = els.apiKey.value;
  // If no key is provided, we might be relying on 'credentials: include' if logged in.
  // But usually for consistent behavior we check key. We'll proceed if key is missing ONLY if base url is foundry.

  if (!key) {
    return mockResponse(gameState.turn === 0);
  }

  const baseUrl = els.baseUrl.value || FOUNDARY_URL_DEFAULT;
  const payload = {
    model: els.modelSelect.value,
    messages: gameState.history,
    temperature: 0.8
  };

  // Construct Authorization header
  let authHeader = `Bearer ${key}`;
  const headers = {
    "Content-Type": "application/json"
  };

  if (key) {
    headers["Authorization"] = authHeader;
  }

  console.log("Calling LLM:", baseUrl);

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: headers,
    credentials: "include", // Important for passing Foundry auth cookies
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`API Error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const content = data.choices[0].message.content;

  try {
    const clean = content.replace(/```json/g, '').replace(/```/g, '').trim();
    const json = JSON.parse(clean);
    gameState.history.push({ role: "assistant", content: clean });
    return json;
  } catch (e) {
    console.error(content);
    return {
      message: content,
      narrative_type: 'incident',
      event_log: 'Data corruption detected',
      metrics_update: { xp: 5 },
      suggestions: []
    };
  }
}

function processResponse(data) {
  gameState.turn++;

  // Render AI Text
  if (data.narrative_type === 'prologue') {
    els.chatFeed.innerHTML += `<div class="prologue-card border-left-anim"><h4 class="fw-bold mb-3">PROLOGUE</h4><div class="lead">${marked.parse(data.message)}</div></div>`;
  } else {
    addBubble("ai", data.message);
  }
  scrollToBottom();

  // Speak only if game is still active
  if (gameState.active) {
    speak(data.message);
  }

  // Update State
  if (data.metrics_update) {
    const m = data.metrics_update;

    if (m.influence) gameState.metrics.influence = Math.min(100, gameState.metrics.influence + m.influence);
    if (m.strategy) gameState.metrics.strategy = Math.min(100, gameState.metrics.strategy + m.strategy);
    if (m.adaptability) gameState.metrics.adaptability = Math.min(100, gameState.metrics.adaptability + m.adaptability);
    if (m.xp) gameState.metrics.xp += m.xp;

    // Level Up
    if (gameState.metrics.xp > gameState.metrics.level * 100) {
      gameState.metrics.level++;
      logEvent(`LEVEL UP! Rank ${gameState.metrics.level} Achieved`);
      showAlert(`Level Up! You are now Rank ${gameState.metrics.level}`, 'success');
    }
  }

  updateHUD();
  if (data.event_log) logEvent(data.event_log);

  // Hints
  renderHints(data.suggestions || []);
}

function mockResponse(isPrologue) {
  return new Promise(r => setTimeout(() => {
    if (isPrologue) {
      r({
        narrative_type: 'prologue',
        message: "The red alert klaxons are blaring. **Sector 7** has gone dark. You stand in the Command Center, the holographic map flickering. <br><br>The Fleet Admiral turns to you. 'Commander, we have lost contact with the colony. Are we looking at a system failure or an attack?' <br><br>State your background to analyze the situation.",
        event_log: 'Simulation Initialized',
        metrics_update: { xp: 0 },
        suggestions: ["I am a Systems Engineer from Core Ops.", "I am a Veteran Tactician from the Frontier Wars."]
      });
    } else {
      r({
        narrative_type: 'incident',
        message: "Your expertise gives you a clear insight. The signal patterns suggest jamming, not failure. <br><br>Suddenly, a transmission breaks through: **'Surrender or burn.'** <br><br>How do you respond?",
        event_log: 'Critical Intel Gained (+20 XP)',
        metrics_update: { xp: 20, strategy: 10, influence: 5 },
        suggestions: ["Open comms and negotiate.", "Raise shields and arm batteries."]
      });
    }
  }, 1500));
}

// --- UI UPDATES ---
function updateHUD() {
  const m = gameState.metrics;
  els.levelVal.innerText = m.level;
  els.xpVal.innerText = m.xp;

  updateBar(els.barInf, els.scoreInf, m.influence);
  updateBar(els.barStrat, els.scoreStrat, m.strategy);
  updateBar(els.barAdapt, els.scoreAdapt, m.adaptability);
}

function updateBar(bar, scoreEl, val) {
  bar.style.width = `${val}%`;
  scoreEl.innerText = val;
}

function logEvent(text) {
  const div = document.createElement("div");
  div.className = "border-start border-2 border-primary ps-2 mb-2 fade-in";
  div.innerHTML = `<span class="text-light">${text}</span>`;
  els.eventLog.prepend(div);
}

function renderHints(hints) {
  els.actionHints.innerHTML = "";
  hints.forEach(h => {
    const chip = document.createElement("button");
    chip.className = "hint-chip";
    chip.innerText = h;
    chip.onclick = () => { els.userInput.value = h; handleAction(); };
    els.actionHints.appendChild(chip);
  });
}

function addBubble(role, text) {
  const div = document.createElement("div");
  div.className = `story-bubble ${role}-bubble mb-4`;

  if (role === 'ai') {
    div.innerHTML = `<div class="fw-bold text-primary small mb-1 text-uppercase">${gameState.scenario.role} AI</div>` + marked.parse(text);
  } else {
    div.innerText = text;
  }
  els.chatFeed.appendChild(div);
}

function scrollToBottom() {
  setTimeout(() => {
    els.chatFeed.scrollTop = els.chatFeed.scrollHeight;
  }, 50);
}

// --- AUDIO ---
function speak(text) {
  if (!window.speechSynthesis || !gameState.active) return;

  // Cancel any previous speech
  speechSynthesis.cancel();

  // Strip markdown for speech
  const clean = text.replace(/[*#_]/g, '').replace(/<br>/g, ' ');
  const u = new SpeechSynthesisUtterance(clean);
  u.rate = 1.0;

  // Use selected voice if available
  if (gameState.selectedVoice) {
    u.voice = gameState.selectedVoice;
  }

  // Auto-start listening when AI finishes speaking
  u.onend = () => {
    if (gameState.active && gameState.recognition) {
      try {
        // Small delay before starting to listen
        setTimeout(() => {
          if (gameState.active) {
            gameState.recognition.start();
          }
        }, 500);
      } catch (e) {
        console.log('Recognition already running or error:', e);
      }
    }
  };

  speechSynthesis.speak(u);
}


function initSTT() {
  if (!("webkitSpeechRecognition" in window)) return;
  const r = new webkitSpeechRecognition();
  r.lang = 'en-US';
  r.continuous = true; // Keep listening continuously
  r.interimResults = true;

  let fullTranscript = '';
  let lastSpeechTime = Date.now();
  let resultIndex = 0; // Track which results we've already processed

  r.onstart = () => {
    // Stop AI from speaking when user starts speaking
    speechSynthesis.cancel();

    // Reset transcript and index
    fullTranscript = '';
    resultIndex = 0;
    lastSpeechTime = Date.now();

    // Add listening animation
    els.btnRecord.classList.add('listening');
    els.btnRecord.innerHTML = '<i class="bi bi-mic-fill fs-5 text-danger"></i>';
  };

  r.onresult = e => {
    // Build transcript from NEW results only (starting from resultIndex)
    let interimTranscript = '';
    let newFinalTranscript = '';

    for (let i = resultIndex; i < e.results.length; i++) {
      const transcript = e.results[i][0].transcript;
      if (e.results[i].isFinal) {
        newFinalTranscript += transcript + ' ';
        resultIndex = i + 1; // Move index forward for processed final results
      } else {
        interimTranscript += transcript;
      }
    }

    // Update full transcript if we have new final results
    if (newFinalTranscript) {
      fullTranscript += newFinalTranscript;
      lastSpeechTime = Date.now();
    }

    // Display current transcript (final + interim)
    els.userInput.value = (fullTranscript + interimTranscript).trim();
    autoExpandInput();

    // Clear any existing timer
    if (gameState.speechSendTimer) {
      clearTimeout(gameState.speechSendTimer);
      gameState.speechSendTimer = null;
    }

    // Start 3-second timer after final result
    if (newFinalTranscript) {
      gameState.speechSendTimer = setTimeout(() => {
        // Stop recognition and send
        r.stop();
        handleAction();
        gameState.speechSendTimer = null;
      }, 3000);
    }
  };

  r.onend = () => {
    // Remove listening animation
    els.btnRecord.classList.remove('listening');
    els.btnRecord.innerHTML = '<i class="bi bi-mic-fill fs-5"></i>';

    // Clear timer if exists
    if (gameState.speechSendTimer) {
      clearTimeout(gameState.speechSendTimer);
      gameState.speechSendTimer = null;
    }
  };

  r.onerror = (e) => {
    console.error('Speech recognition error:', e.error);
    els.btnRecord.classList.remove('listening');
    els.btnRecord.innerHTML = '<i class="bi bi-mic-fill fs-5"></i>';

    // Only show error if it's not a normal stop
    if (e.error !== 'no-speech' && e.error !== 'aborted') {
      showAlert('Speech recognition error: ' + e.error, 'warning');
    }

    // Clear timer
    if (gameState.speechSendTimer) {
      clearTimeout(gameState.speechSendTimer);
      gameState.speechSendTimer = null;
    }
  };

  gameState.recognition = r;
}


// Auto-expand input field
function autoExpandInput() {
  const input = els.userInput;
  input.style.height = 'auto';
  const newHeight = Math.min(input.scrollHeight, 144); // Max 144px (3 rows)
  input.style.height = newHeight + 'px';

  // Add scrollbar if content exceeds max height
  if (input.scrollHeight > 144) {
    input.classList.add('expanded');
  } else {
    input.classList.remove('expanded');
  }
}

function wireEvents() {
  els.btnSend.addEventListener("click", handleAction);
  els.userInput.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) handleAction(); });

  // Config Save
  els.btnSaveConfig.addEventListener("click", saveConfig);
  // Also save when toggling STT explicitly? Optional, but save button covers it.

  // Auto-expand on input

  // Auto-expand on input
  els.userInput.addEventListener("input", autoExpandInput);

  els.btnRecord.addEventListener("click", () => {
    if (gameState.useCloudSTT) {
      toggleCloudRecording();
    } else {
      if (gameState.recognition) {
        try {
          gameState.recognition.start();
        } catch (e) {
          console.error('Recognition start error:', e);
        }
      }
    }
  });
  els.btnEnd.addEventListener("click", window.endGame);
}

// Stop speech on page unload/refresh
window.addEventListener('beforeunload', () => {
  speechSynthesis.cancel();
});

document.addEventListener("DOMContentLoaded", init);

// --- CLOUD AUDIO RECORDING ---
async function toggleCloudRecording() {
  if (gameState.isRecording) {
    stopCloudRecording();
  } else {
    await startCloudRecording();
  }
}

async function startCloudRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    gameState.mediaRecorder = new MediaRecorder(stream);
    gameState.audioChunks = [];

    gameState.mediaRecorder.ondataavailable = event => {
      gameState.audioChunks.push(event.data);
    };

    gameState.mediaRecorder.onstop = async () => {
      const audioBlob = new Blob(gameState.audioChunks, { type: 'audio/webm' }); // Use webm for broad compatibility
      await transcribeAudio(audioBlob);
    };

    gameState.mediaRecorder.start();
    gameState.isRecording = true;

    // UI Update
    els.btnRecord.classList.add('listening');
    els.btnRecord.innerHTML = '<i class="bi bi-stop-fill fs-5 text-danger"></i>';
    els.userInput.placeholder = "Recording... Click stop to finish.";
  } catch (err) {
    console.error("Error accessing microphone:", err);
    showAlert("Microphone access denied: " + err.message, 'danger');
  }
}

function stopCloudRecording() {
  if (gameState.mediaRecorder && gameState.isRecording) {
    gameState.mediaRecorder.stop();
    gameState.isRecording = false;

    // UI Update
    els.btnRecord.classList.remove('listening');
    els.btnRecord.innerHTML = '<i class="bi bi-mic-fill fs-5"></i>';
    els.userInput.placeholder = "Processing audio...";

    // Stop tracks
    gameState.mediaRecorder.stream.getTracks().forEach(track => track.stop());
  }
}

async function transcribeAudio(blob) {
  const key = els.apiKey.value;
  if (!key) {
    showAlert("API Key required for Cloud Transcription", "warning");
    els.userInput.placeholder = "What do you do?";
    return;
  }

  // Show loading
  els.userInput.value = "Transcribing...";

  const formData = new FormData();
  formData.append("file", blob, "recording.webm");
  formData.append("model", "whisper-1");

  const baseUrl = els.baseUrl.value || FOUNDARY_URL_DEFAULT;
  // Adjust URL for audio endpoint (assume standard OpenAI structure)
  // If baseUrl is .../v1, we use .../v1/audio/transcriptions
  // Ensure we don't double slash
  const url = `${baseUrl.replace(/\/chat\/completions$/, '')}/audio/transcriptions`;

  try {
    // Construct Authorization header
    let authHeader = `Bearer ${key}`;
    const headers = {};
    if (key) {
      headers["Authorization"] = authHeader;
    }


    const res = await fetch(url, {
      method: "POST",
      headers: headers,
      credentials: "include",
      body: formData
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Transcription failed: ${err}`);
    }

    const data = await res.json();
    const text = data.text;

    if (text) {
      els.userInput.value = text;
      autoExpandInput();
      // Auto-send as per "Proceed with the rest of the flow"
      handleAction();
    } else {
      throw new Error("No text returned");
    }

  } catch (err) {
    console.error(err);
    showAlert(err.message, "danger");
    els.userInput.value = "";
    els.userInput.placeholder = "What do you do?";
  }
}
