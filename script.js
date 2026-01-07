const FOUNDARY_BASE_URL = "https://llmfoundry.straive.com/openai/v1";

const scenarios = [
  {
    title: "Frontier Lines (Strategy)",
    blurb: "Hold a foggy valley checkpoint with scarce ammo and civilians nearby.",
    example: "Shift two squads to the ridge and delay artillery until visuals are clear.",
    system: "You are a tactical evaluator. Score clarity, risk, and logistics. Return JSON.",
    mockResponse: {
      feedback: "Good ridge move; preserves artillery. Watch ammo burn and fog gaps.",
      env_delta: ["Ridge visibility improves", "Ammo -5%", "Morale +3"],
      score: 78,
      next_step: "Stage medics at the choke."
    }
  },
  {
    title: "Orbital Outpost (Strategy)",
    blurb: "Defend a Europa mining ring; keep O2 and shields stable.",
    example: "Seal cargo hatch, vent corridor C, reroute power to inner turrets.",
    system: "You evaluate station defense. Include oxygen/heat impact. JSON with feedback/env_delta/score.",
    mockResponse: {
      feedback: "Vent buys time; minor O2 hit. Inner turrets stronger; prepare for reroute lag.",
      env_delta: ["O2 -4%", "Turrets +15% output", "Boarders slowed"],
      score: 81,
      next_step: "Lock secondary hatch; rotate drones to weld seams."
    }
  },
  {
    title: "Promotion Panel (Interview)",
    blurb: "VP-round behavioral interview; show impact, tradeoffs, delegation.",
    example: "I cut roadmap scope by 20% to ship on time, pairing seniors with interns for QA.",
    system: "You are an executive interviewer. Score brevity, impact, leadership. JSON output.",
    mockResponse: {
      feedback: "Impact-first and clear. Add reliability metrics to cement the decision.",
      env_delta: ["Confidence +1", "Risk: metrics missing"],
      score: 84,
      next_step: "Cite uptime/defect deltas from the scope cut."
    }
  },
  {
    title: "Live Coding Pair",
    blurb: "Defend your solution and complexity under time pressure.",
    example: "I'd implement LRU with a hashmap and doubly linked list for O(1) get/put.",
    system: "You are a coding interviewer. Evaluate correctness, complexity, and tests. JSON reply.",
    mockResponse: {
      feedback: "Solid DS choice. Mention eviction path and overwrite tests.",
      env_delta: ["Needs tests", "Complexity accepted"],
      score: 79,
      next_step: "List edge cases: capacity 1, duplicate puts, misses."
    }
  },
  {
    title: "Personality Coaching",
    blurb: "Coach assertiveness and clarity without losing empathy.",
    example: "I freeze when senior folks question my roadmap.",
    system: "You are a concise coach. Surface limiting belief, provide drill, set metric. JSON reply.",
    mockResponse: {
      feedback: "Belief: title outweighs your data. Use one-metric rebuttal before engaging.",
      env_delta: ["Confidence +2", "Drill assigned", "Metric set: 3 concise replies"],
      score: 74,
      next_step: "Practice 2-sentence answers with one clarifier."
    }
  }
];

const els = {
  demoCards: document.getElementById("demo-cards"),
  systemPrompt: document.getElementById("system-prompt"),
  userPrompt: document.getElementById("user-prompt"),
  responseContainer: document.getElementById("response-container"),
  responseContent: document.getElementById("response-content"),
  btnGenerate: document.getElementById("btn-generate"),
  btnNew: document.getElementById("btn-new-dataset"),
  btnRecord: document.getElementById("btn-record"),
  modelSelect: document.getElementById("model-select"),
  apiKey: document.getElementById("api-key"),
  configBtn: document.getElementById("config-btn")
};

const state = {
  selectedIndex: 0,
  apiKey: "",
  model: "gpt-4.1-mini",
  isRecording: false,
  recognition: null
};

function renderDemoCards() {
  els.demoCards.innerHTML = "";
  scenarios.forEach((demo, idx) => {
    const col = document.createElement("div");
    col.className = "col-md-6 col-lg-4";
    col.innerHTML = `
      <div class="card h-100 demo-card ${idx === state.selectedIndex ? "border-primary" : ""}" style="cursor: pointer;" data-demo-index="${idx}">
        <div class="card-body">
          <h6 class="card-title">${demo.title}</h6>
          <p class="card-text small text-muted">${demo.blurb}</p>
        </div>
      </div>
    `;
    col.querySelector(".demo-card").addEventListener("click", () => selectDemo(idx));
    els.demoCards.appendChild(col);
  });
}

function selectDemo(index) {
  state.selectedIndex = index;
  renderDemoCards();
  els.userPrompt.value = scenarios[index].example;
  showResponse(null);
}

function showResponse(result) {
  if (!result) {
    els.responseContainer.classList.add("d-none");
    return;
  }
  els.responseContainer.classList.remove("d-none");
  const envDelta = result.env_delta || result.envDelta || [];
  const nextStep = result.next_step || result.nextStep;
  els.responseContent.innerHTML = `
    <pre class="mb-2"><code>${JSON.stringify(
      {
        feedback: result.feedback,
        env_delta: envDelta,
        score: result.score,
        next_step: nextStep,
        speak_text: result.speak_text || result.speakText
      },
      null,
      2
    )}</code></pre>
  `;
}

function parseLLMContent(content) {
  if (!content) return null;
  try {
    return typeof content === "string" ? JSON.parse(content) : content;
  } catch (err) {
    const match = content.match(/\{[\s\S]*\}/);
    if (match) {
      try {
        return JSON.parse(match[0]);
      } catch (e) {
        return null;
      }
    }
    return null;
  }
}

async function callLLM(userText, systemPrompt, model, apiKey) {
  const payload = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userText }
    ],
    temperature: 0.35
  };

  const resp = await fetch(`${FOUNDARY_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify(payload)
  });

  if (!resp.ok) {
    throw new Error(`LLM error ${resp.status}`);
  }

  const data = await resp.json();
  const content = data?.choices?.[0]?.message?.content;
  return parseLLMContent(content) || { feedback: content || "No response", env_delta: [], score: null };
}

async function handleGenerate() {
  const demo = scenarios[state.selectedIndex];
  const userText = els.userPrompt.value.trim();
  const systemPrompt = els.systemPrompt.value.trim();
  if (!userText) {
    return showResponse({ feedback: "Provide a spoken/typed turn first.", env_delta: [], score: null });
  }

  let result;
  if (state.apiKey) {
    try {
      result = await callLLM(userText, `${demo.system}\n${systemPrompt}`, state.model, state.apiKey);
    } catch (err) {
      console.error("LLM error, using mock", err);
      result = demo.mockResponse;
    }
  } else {
    result = demo.mockResponse;
  }

  showResponse(result);
  speak(result.speak_text || result.feedback);
  els.btnNew.classList.remove("d-none");
}

function handleNewSession() {
  els.userPrompt.value = "";
  els.responseContent.innerHTML = "";
  els.responseContainer.classList.add("d-none");
  els.btnNew.classList.add("d-none");
}

function speak(text) {
  if (!text || !window.speechSynthesis) return;
  const utter = new SpeechSynthesisUtterance(text);
  utter.rate = 1.02;
  speechSynthesis.cancel();
  speechSynthesis.speak(utter);
}

function initSTT() {
  if (!("webkitSpeechRecognition" in window)) return;
  const recognition = new webkitSpeechRecognition();
  recognition.lang = "en-US";
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.onresult = (event) => {
    const transcript = event.results[0][0].transcript;
    els.userPrompt.value = transcript;
    handleGenerate();
  };
  recognition.onend = () => {
    state.isRecording = false;
    els.btnRecord.innerHTML = `<i class="bi bi-mic-fill me-1"></i>Record Voice`;
  };
  state.recognition = recognition;
}

function toggleRecord() {
  if (!state.recognition) {
    showResponse({ feedback: "Browser STT unavailable; use text or plug a standard STT API.", env_delta: [], score: null });
    return;
  }
  if (state.isRecording) {
    state.recognition.stop();
    state.isRecording = false;
    els.btnRecord.innerHTML = `<i class="bi bi-mic-fill me-1"></i>Record Voice`;
  } else {
    state.recognition.start();
    state.isRecording = true;
    els.btnRecord.innerHTML = `<i class="bi bi-dot"></i>Listening...`;
  }
}

function wireEvents() {
  els.btnGenerate.addEventListener("click", handleGenerate);
  els.btnNew.addEventListener("click", handleNewSession);
  els.btnRecord.addEventListener("click", toggleRecord);
  els.modelSelect.addEventListener("input", (e) => {
    state.model = e.target.value || "gpt-4.1-mini";
  });
  els.apiKey.addEventListener("input", (e) => {
    state.apiKey = e.target.value.trim();
  });
  els.configBtn.addEventListener("click", () => {
    els.apiKey.focus();
  });
}

function init() {
  renderDemoCards();
  selectDemo(0);
  initSTT();
  wireEvents();
}

document.addEventListener("DOMContentLoaded", init);
