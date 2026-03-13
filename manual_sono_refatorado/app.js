const STORAGE_KEY = "manualSono_CBMDF_refatorado_v1";

const DEFAULT_STATE = {
  quick: { hours:"", awakenings:0, demand:"media", stress:"medio", cafLate:false, pain:false },
  checklist: { dark:false, noise:false, phone:false, breath:false, caf:false, temp:false },
  nap: { presetMin:15, latencyMin:5, sound:"on" },
  caffeine: { dateISO:"", mg:0, entries:[] },
  ui: { activeView:"home" }
};

let state = loadState();

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

function todayISO(){
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth()+1).padStart(2, "0");
  const da = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${da}`;
}
function fmtMMSS(seconds){
  const s = Math.max(0, Math.floor(seconds));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
function mergeDefaults(obj, defaults){
  if(typeof defaults !== "object" || defaults === null) return obj ?? defaults;
  const out = Array.isArray(defaults) ? [] : {};
  const keys = new Set([...Object.keys(defaults), ...(obj ? Object.keys(obj) : [])]);
  for(const key of keys){
    const dv = defaults[key];
    const ov = obj ? obj[key] : undefined;
    if(Array.isArray(dv)) out[key] = Array.isArray(ov) ? ov : structuredClone(dv);
    else if(typeof dv === "object" && dv !== null) out[key] = mergeDefaults(ov ?? {}, dv);
    else out[key] = ov === undefined ? dv : ov;
  }
  return out;
}
function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return structuredClone(DEFAULT_STATE);
    return mergeDefaults(JSON.parse(raw), DEFAULT_STATE);
  }catch{
    return structuredClone(DEFAULT_STATE);
  }
}
function saveState(){
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function scrollTopSmooth(){
  window.scrollTo({ top:0, behavior:"smooth" });
}

function openDrawer(){
  $("#drawer").classList.add("open");
  $("#overlay").hidden = false;
  $("#btnMenu").setAttribute("aria-expanded", "true");
}
function closeDrawer(){
  $("#drawer").classList.remove("open");
  $("#overlay").hidden = true;
  $("#btnMenu").setAttribute("aria-expanded", "false");
}

function setActiveView(view){
  state.ui.activeView = view;
  saveState();
  $$(".navItem").forEach(btn => btn.classList.toggle("active", btn.dataset.view === view));
  $$(".view").forEach(section => section.classList.toggle("active", section.dataset.view === view));
  $("#main")?.focus();
  scrollTopSmooth();
  if(window.matchMedia("(max-width: 980px)").matches) closeDrawer();
}

function computeRisk(q){
  const hours = Number(q.hours);
  const awakenings = Number(q.awakenings || 0);

  let score = 0;

  if(!Number.isFinite(hours)) score += 28;
  else if(hours < 5) score += 55;
  else if(hours < 6) score += 40;
  else if(hours < 7) score += 24;
  else if(hours < 8) score += 10;
  else score += 4;

  if(awakenings >= 5) score += 16;
  else if(awakenings >= 3) score += 10;
  else if(awakenings >= 1) score += 5;

  if(q.demand === "alta") score += 14;
  else if(q.demand === "media") score += 8;
  else score += 2;

  if(q.stress === "alto") score += 10;
  else if(q.stress === "medio") score += 6;
  else score += 2;

  if(q.pain) score += 8;
  if(q.cafLate) score += 8;

  score = Math.round(clamp(score, 0, 100));

  let band = "low";
  if(score >= 70) band = "high";
  else if(score >= 45) band = "moderate";

  return { score, band };
}

function riskLabel(band){
  if(band === "low") return { txt:"Baixo", border:"rgba(34,197,94,0.60)", bg:"rgba(34,197,94,0.14)" };
  if(band === "moderate") return { txt:"Moderado", border:"rgba(245,158,11,0.65)", bg:"rgba(245,158,11,0.14)" };
  return { txt:"Alto", border:"rgba(239,68,68,0.65)", bg:"rgba(239,68,68,0.14)" };
}
function paintBadge(el, band){
  const r = riskLabel(band);
  el.textContent = r.txt;
  el.style.borderColor = r.border;
  el.style.background = r.bg;
}
function nextStepFromBand(band){
  if(band === "low") return "Rotina habitual com bom senso";
  if(band === "moderate") return "Reduzir carga e considerar cochilo breve";
  return "Recuperação, prudência e atenção extra";
}
function buildPlan(risk, q){
  const steps = [];

  if(risk.band === "low"){
    steps.push("Mantenha rotina de recuperação, sem forçar treino até o limite.");
    steps.push("Preserve um corte de cafeína e reduza telas perto do horário de dormir.");
    steps.push("Aproveite o dia para reforçar hábitos que facilitem a próxima noite.");
  }else if(risk.band === "moderate"){
    steps.push("Priorize treino leve a moderado, com foco em técnica e execução estável.");
    steps.push("Se houver janela segura, um Power Nap curto pode ser útil.");
    steps.push("Reduza exposição a cafeína perto do fim do dia e tente proteger a próxima oportunidade de sono.");
  }else{
    steps.push("Hoje a prioridade é recuperação: treino leve, mobilidade ou sessão técnica simples.");
    steps.push("Se possível, faça cochilo breve de 15 a 20 minutos e dê alguns minutos para retomar atenção após acordar.");
    steps.push("Tenha mais cautela em direção, tarefas críticas e decisões que exigem precisão.");
  }

  if(q.pain) steps.push("Dor relevante hoje: evite impacto, carga alta e movimentos que pioram o desconforto.");
  if(q.demand === "alta") steps.push("Demanda alta no serviço: aumente a margem de prudência e simplifique o que puder.");
  if(q.cafLate) steps.push("Houve cafeína perto do sono: vale caprichar no ambiente e evitar repetir esse padrão à noite.");
  return steps;
}
function getRiskExplanation(q){
  const explainParts = [];
  const hours = Number(q.hours);

  if(Number.isFinite(hours)){
    if(hours < 5) explainParts.push("Poucas horas de sono.");
    else if(hours < 7) explainParts.push("Sono abaixo do ideal.");
    else explainParts.push("Sono em faixa mais favorável.");
  }else{
    explainParts.push("Horas de sono não informadas.");
  }

  if(q.awakenings >= 3) explainParts.push("Sono mais fragmentado.");
  if(q.demand === "alta") explainParts.push("Demanda operacional alta.");
  if(q.stress === "alto") explainParts.push("Estresse elevado.");
  if(q.cafLate) explainParts.push("Cafeína perto do horário de dormir.");
  if(q.pain) explainParts.push("Dor relevante hoje.");

  return explainParts.join(" ");
}

function updateDashboard(){
  state.quick.hours = $("#qHours").value;
  state.quick.awakenings = Number($("#qAwakenings").value || 0);
  state.quick.demand = $("#qDemand").value;
  state.quick.stress = $("#qStress").value;
  state.quick.cafLate = $("#qCafLate").checked;
  state.quick.pain = $("#qPain").checked;

  const risk = computeRisk(state.quick);

  paintBadge($("#riskBadge"), risk.band);
  $("#riskTitle").textContent = `Risco ${riskLabel(risk.band).txt} • ${risk.score}/100`;
  $("#riskExplain").textContent = `${getRiskExplanation(state.quick)} Faixas usadas: 0–44 baixo, 45–69 moderado, 70 ou mais alto.`;

  const plan = buildPlan(risk, state.quick);
  const planList = $("#planList");
  planList.innerHTML = "";
  plan.forEach(step => {
    const li = document.createElement("li");
    li.textContent = step;
    planList.appendChild(li);
  });

  $("#miniNap").textContent =
    risk.band === "high" ? "Preferir 15–20 min, com retorno gradual." :
    risk.band === "moderate" ? "Pode ser útil se houver oportunidade segura." :
    "Só se necessário, sem substituir sono regular.";

  $("#miniTrain").textContent =
    risk.band === "high" ? "Recuperação ou técnica leve." :
    risk.band === "moderate" ? "Reduzido e controlado." :
    "Normal, sem exagero.";

  $("#miniCaf").textContent =
    state.quick.cafLate ? "Corte mais cedo e mais disciplina hoje." : "Usar cedo, com propósito.";

  renderSummary(risk);
  saveState();
  refreshSidebar();
}

function renderSummary(risk){
  const items = [
    ["Risco", `${riskLabel(risk.band).txt} (${risk.score}/100)`],
    ["Sono", getSleepSummary()],
    ["Treino", getTrainSummary(risk)],
    ["Power Nap", getNapSummary(risk)],
    ["Cafeína", getCaffeineSummary()],
    ["Alerta", getAlertSummary(risk)]
  ];

  const root = $("#summaryList");
  root.innerHTML = "";
  items.forEach(([key, value]) => {
    const item = document.createElement("div");
    item.className = "summaryItem";

    const k = document.createElement("div");
    k.className = "summaryKey";
    k.textContent = key;

    const v = document.createElement("div");
    v.className = "summaryValue";
    v.textContent = value;

    item.appendChild(k);
    item.appendChild(v);
    root.appendChild(item);
  });
}
function getSleepSummary(){
  const h = Number(state.quick.hours);
  if(!Number.isFinite(h)) return "Horas de sono não informadas.";
  if(h < 5) return "Sono muito curto nas últimas 24 horas.";
  if(h < 7) return "Sono abaixo do ideal para boa recuperação.";
  return "Sono em faixa mais favorável.";
}
function getTrainSummary(risk){
  if(state.quick.pain) return "Treino conservador, priorizando técnica, mobilidade e ausência de piora da dor.";
  if(risk.band === "high") return "Treino leve ou recuperação.";
  if(risk.band === "moderate") return "Treino reduzido, com controle de intensidade.";
  return "Treino habitual, evitando excesso.";
}
function getNapSummary(risk){
  if(risk.band === "high") return "Cochilo breve de 15 a 20 min pode ajudar.";
  if(risk.band === "moderate") return "Considerar cochilo curto se houver oportunidade segura.";
  return "Não é obrigatório; usar apenas se necessário.";
}
function getCaffeineSummary(){
  if(state.quick.cafLate) return "Houve cafeína perto do sono. Vale antecipar o corte hoje.";
  return "Use cedo e evite aproximar do horário de dormir.";
}
function getAlertSummary(risk){
  if(risk.band === "high") return "Mais prudência em direção, tarefas críticas e tomada de decisão cansada.";
  return "Se houver ronco alto, pausas respiratórias, sonolência perigosa ou insônia persistente, procure avaliação.";
}

function refreshSidebar(){
  const risk = computeRisk(state.quick);
  $("#sideRisk").textContent = riskLabel(risk.band).txt;
  $("#sideNext").textContent = nextStepFromBand(risk.band);
  $("#sideSummary").textContent = getTrainSummary(risk);
  refreshCaffeineDayUI();
}

function renderChecklist(){
  const root = $("#sleepChecklist");
  if(!root) return;

  const items = [
    ["dark", "Ambiente mais escuro"],
    ["noise", "Menos ruído ou menos estímulo no quarto"],
    ["phone", "Menos tela perto do sono"],
    ["breath", "Respiração ou desaceleração por alguns minutos"],
    ["caf", "Sem cafeína perto do sono"],
    ["temp", "Ambiente mais fresco e confortável"]
  ];

  root.innerHTML = "";
  for(const [key, label] of items){
    const wrapper = document.createElement("label");
    wrapper.className = "checkItem";

    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = !!state.checklist[key];
    cb.setAttribute("aria-label", label);
    cb.addEventListener("change", () => {
      state.checklist[key] = cb.checked;
      saveState();
    });

    const span = document.createElement("span");
    span.textContent = label;

    wrapper.appendChild(cb);
    wrapper.appendChild(span);
    root.appendChild(wrapper);
  }
}

function beep(freq = 880, ms = 90, vol = 0.04){
  try{
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.value = vol;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    setTimeout(() => {
      o.stop();
      ctx.close();
    }, ms);
  }catch{}
}

function createTimer(displayEl, phaseEl, ringEl, onDone){
  let remaining = 0;
  let total = 0;
  let interval = null;
  let running = false;

  function setProgress(){
    if(!ringEl || total <= 0) return;
    const progress = ((total - remaining) / total) * 100;
    ringEl.style.setProperty("--p", `${clamp(progress, 0, 100)}%`);
  }

  function tick(){
    if(!running) return;
    remaining--;
    displayEl.textContent = fmtMMSS(remaining);
    setProgress();
    if(remaining <= 0){
      stop(false);
      onDone?.();
    }
  }

  function start(seconds, phaseText){
    total = seconds;
    remaining = seconds;
    running = true;
    if(phaseEl) phaseEl.textContent = phaseText || "Rodando";
    displayEl.textContent = fmtMMSS(remaining);
    setProgress();
    if(interval) clearInterval(interval);
    interval = setInterval(tick, 1000);
  }

  function pause(){
    running = false;
    if(phaseEl) phaseEl.textContent = "Pausado";
  }

  function stop(resetText = true){
    running = false;
    if(interval) clearInterval(interval);
    interval = null;
    total = 0;
    remaining = 0;
    if(resetText){
      displayEl.textContent = "00:00";
      if(phaseEl) phaseEl.textContent = "Pronto";
      if(ringEl) ringEl.style.setProperty("--p", "0%");
    }
  }

  return { start, pause, stop };
}

let napTimer;

function initNap(){
  const ring = $(".ring");
  const timeEl = $("#napTime");
  const phaseEl = $("#napPhase");

  napTimer = createTimer(timeEl, phaseEl, ring, () => {
    if($("#napSound").value === "on"){
      beep(740, 140);
      setTimeout(() => beep(740, 140), 180);
    }
    $("#napTip").textContent = "Fim do cochilo. Levante com calma, hidrate-se, ande 1 a 2 minutos e evite tarefa crítica imediata.";
    phaseEl.textContent = "Concluído";
  });

  $$(".presetBtn").forEach(btn => {
    btn.addEventListener("click", () => {
      $$(".presetBtn").forEach(b => b.classList.toggle("active", b === btn));
      state.nap.presetMin = Number(btn.dataset.min);
      saveState();
      $("#napTip").textContent = "Ao terminar, levante com calma, hidrate-se e evite voltar imediatamente para tarefa crítica nos primeiros minutos.";
    });
  });

  const active = $(`.presetBtn[data-min="${state.nap.presetMin}"]`);
  if(active) $$(".presetBtn").forEach(btn => btn.classList.toggle("active", btn === active));

  $("#napLatency").value = String(state.nap.latencyMin);
  $("#napSound").value = state.nap.sound;

  $("#napLatency").addEventListener("change", () => {
    state.nap.latencyMin = Number($("#napLatency").value);
    saveState();
  });
  $("#napSound").addEventListener("change", () => {
    state.nap.sound = $("#napSound").value;
    saveState();
  });

  $("#napStart").addEventListener("click", () => {
    const totalSeconds = (state.nap.presetMin + state.nap.latencyMin) * 60;
    $("#napTip").textContent = `Timer inclui ${state.nap.latencyMin} min para adormecer. Ao acordar, dê alguns minutos para recuperar atenção.`;
    napTimer.start(totalSeconds, "Power Nap");
  });

  $("#napPause").addEventListener("click", () => napTimer.pause());
  $("#napStop").addEventListener("click", () => {
    napTimer.stop();
    $("#napTip").textContent = "Ao terminar, levante com calma, hidrate-se e evite voltar imediatamente para tarefa crítica nos primeiros minutos.";
  });
}

const EXERCISES = {
  "Agachamento": {
    how: "Pés na largura do ombro. Desça como se fosse sentar e suba com controle.",
    tips: "Joelhos alinhados aos pés. Se perder postura, reduza a amplitude."
  },
  "Passada": {
    how: "Dê um passo à frente, desça e suba. Depois troque a perna.",
    tips: "Mantenha tronco firme. Se incomodar o joelho, reduza profundidade."
  },
  "Flexão": {
    how: "Mãos no chão, corpo alinhado, desça com controle e suba.",
    tips: "Se estiver pesado, faça com mãos elevadas em banco ou parede."
  },
  "Remada": {
    how: "Puxe halter, elástico ou objeto em direção ao tronco com coluna estável.",
    tips: "Pense em levar cotovelos para trás, sem encolher os ombros."
  },
  "Prancha": {
    how: "Antebraços no chão, corpo reto, abdômen firme e respiração contínua.",
    tips: "Se a lombar cair, pare, reajuste e volte."
  },
  "Caminhada rápida": {
    how: "Ande em ritmo acelerado por blocos curtos.",
    tips: "Postura alta, respiração controlada e ritmo sustentável."
  },
  "Mobilidade leve": {
    how: "Faça movimentos confortáveis de tornozelo, quadril, coluna torácica e ombros.",
    tips: "Evite dor. O objetivo é preparar, não forçar."
  }
};

const CAFFEINE_SOURCES = {
  "cafe-filtrado-240": { label:"Café filtrado 240 ml", mg:95 },
  "espresso-30": { label:"Espresso 30 ml", mg:60 },
  "cafe-forte-240": { label:"Café coado forte 240 ml", mg:120 },
  "cafe-soluvel-240": { label:"Café solúvel 240 ml", mg:60 },
  "cappuccino-240": { label:"Cappuccino 240 ml", mg:75 },
  "cha-preto-240": { label:"Chá preto 240 ml", mg:45 },
  "cha-verde-240": { label:"Chá verde 240 ml", mg:30 },
  "energetico-250": { label:"Energético 250 ml", mg:80 },
  "energetico-473": { label:"Energético 473 ml", mg:160 },
  "cola-350": { label:"Refrigerante cola 350 ml", mg:35 },
  "chocolate-30": { label:"Chocolate 30 g", mg:10 },
  "custom": { label:"Outro valor manual", mg:0 }
};

function unique(list){
  return [...new Set(list)];
}

function renderExerciseHelp(names){
  const root = $("#exerciseHelpList");
  root.innerHTML = "";
  names.forEach(name => {
    const data = EXERCISES[name];
    if(!data) return;

    const div = document.createElement("div");
    div.className = "helpItem";
    div.innerHTML = `
      <div class="helpItemTitle">${name}</div>
      <div class="helpItemBody"><strong>Como fazer:</strong> ${data.how}</div>
      <div class="helpItemBody"><strong>Dica:</strong> ${data.tips}</div>
    `;
    root.appendChild(div);
  });
}

function genTraining(){
  const band = $("#trainBand").value;
  const goal = $("#trainGoal").value;
  const time = Number($("#trainTime").value);
  const equip = $("#trainEquip").value;
  const pain = !!state.quick.pain;
  const highDemand = state.quick.demand === "alta";

  let profile = "treino normal";
  let intensity = "Moderado (RPE 6–7)";

  if(band === "red" || pain){
    profile = pain ? "recuperação com proteção de dor" : "recuperação";
    intensity = "Leve (RPE 4–5)";
  }else if(band === "yellow" || highDemand){
    profile = "condicionamento leve / técnica";
    intensity = "Leve a moderado (RPE 5–6)";
  }else{
    profile = goal === "tecnica" ? "técnica" : "treino normal";
  }

  const lines = [];
  const chosen = [];

  lines.push(`Perfil do dia: ${profile}`);
  lines.push(`Tempo: ${time} min`);
  lines.push(`Intensidade: ${intensity}`);
  lines.push(`Equipamento: ${equip}`);
  lines.push("Regra central: pare antes de deteriorar técnica, dor ou concentração.");
  lines.push("");

  lines.push("1) Aquecimento (5 min)");
  lines.push("- Caminhada rápida ou mobilidade leve");
  chosen.push("Caminhada rápida", "Mobilidade leve");

  lines.push("");
  lines.push("2) Parte principal");

  if(profile.includes("recuperação")){
    chosen.push("Mobilidade leve", "Agachamento", "Prancha");
    lines.push("- Mobilidade leve: 6 a 8 min");
    lines.push("- Agachamento controlado: 2 a 3 séries de 8 a 10 repetições");
    lines.push("- Prancha: 2 séries de 20 a 30 segundos");
    lines.push("- Caminhada leve no final, se estiver confortável");
  }else if(goal === "forca"){
    chosen.push("Agachamento", "Flexão", "Remada", "Prancha");
    lines.push("- Agachamento: 2 a 4 séries de 8 a 12 repetições");
    lines.push("- Flexão: 2 a 4 séries de 6 a 12 repetições");
    lines.push("- Remada: 2 a 4 séries de 8 a 12 repetições");
    lines.push("- Prancha: 2 a 3 séries de 20 a 40 segundos");
  }else if(goal === "cond"){
    chosen.push("Agachamento", "Passada", "Flexão", "Caminhada rápida");
    const rounds = band === "green" && !highDemand ? 4 : 3;
    lines.push(`- Circuito: ${rounds} voltas`);
    lines.push("- Agachamento: 30s");
    lines.push("- Passada: 30s");
    lines.push("- Flexão: 30s");
    lines.push("- Caminhada rápida: 60s");
    lines.push("- Descanso: 60s entre voltas");
  }else{
    chosen.push("Mobilidade leve", "Agachamento", "Prancha", "Remada");
    lines.push("- Mobilidade leve: 6 a 8 min");
    lines.push("- Agachamento: 2 a 3 séries de 8 a 10 repetições");
    lines.push("- Remada: 2 a 3 séries de 8 a 12 repetições");
    lines.push("- Prancha: 2 séries de 20 a 30 segundos");
  }

  lines.push("");
  lines.push("3) Finalização (3 a 5 min)");
  lines.push("- Caminhada leve + respiração lenta");
  lines.push("- Se houver dor, finalize sem buscar fadiga extra");

  $("#trainingOut").textContent = lines.join("\n");
  renderExerciseHelp(unique(chosen));
}

function getBreathConfig(mode){
  if(mode === "box"){
    return {
      name:"Respiração quadrada",
      total:3 * 60,
      guide:[
        "Inspire por 4 segundos.",
        "Segure por 4 segundos.",
        "Expire por 4 segundos.",
        "Segure por 4 segundos.",
        "Repita até o fim do timer."
      ]
    };
  }
  if(mode === "478"){
    return {
      name:"4-7-8",
      total:4 * 60,
      guide:[
        "Inspire por 4 segundos.",
        "Segure por 7 segundos.",
        "Expire por 8 segundos.",
        "Repita até o fim do timer."
      ]
    };
  }
  if(mode === "pmr"){
    return {
      name:"Relaxamento progressivo",
      total:6 * 60,
      guide:[
        "Contraia e solte grupos musculares em sequência: pés, pernas, quadril, abdômen, ombros e rosto.",
        "Use força leve e sem dor.",
        "Finalize com respiração lenta e natural."
      ]
    };
  }
  return {
    name:"Suspiro fisiológico",
    total:2 * 60,
    guide:[
      "Faça uma inspiração nasal.",
      "Complete com uma segunda inspiração curta.",
      "Expire de forma longa e sem pressa.",
      "Repita até o fim do timer."
    ]
  };
}

function initBreath(){
  const guideEl = $("#breathGuide");
  const cueEl = $("#breathCue");
  const modeSel = $("#breathMode");
  const display = $("#breathTime");

  function renderGuide(){
    const cfg = getBreathConfig(modeSel.value);
    guideEl.innerHTML = "";
    cfg.guide.forEach(text => {
      const li = document.createElement("li");
      li.textContent = text;
      guideEl.appendChild(li);
    });
    cueEl.textContent = `Selecionado: ${cfg.name}`;
  }

  renderGuide();
  modeSel.addEventListener("change", renderGuide);

  let remaining = 0;
  let interval = null;
  let running = false;

  function stop(){
    running = false;
    if(interval) clearInterval(interval);
    interval = null;
    display.textContent = "00:00";
    cueEl.textContent = "Pronto";
  }
  function pause(){
    running = false;
    cueEl.textContent = "Pausado";
  }
  function start(seconds){
    stop();
    remaining = seconds;
    running = true;
    display.textContent = fmtMMSS(remaining);
    cueEl.textContent = `Executando: ${getBreathConfig(modeSel.value).name}`;
    interval = setInterval(() => {
      if(!running) return;
      remaining--;
      display.textContent = fmtMMSS(remaining);
      if(remaining <= 0){
        stop();
        if($("#soundOn").value === "on"){
          beep(660, 120, 0.04);
          setTimeout(() => beep(660, 120, 0.04), 160);
        }
        cueEl.textContent = "Concluído";
      }
    }, 1000);
  }

  $("#breathStart").addEventListener("click", () => start(getBreathConfig($("#breathMode").value).total));
  $("#breathPause").addEventListener("click", pause);
  $("#breathStop").addEventListener("click", stop);
}

function ensureCaffeineDate(){
  const iso = todayISO();
  if(state.caffeine.dateISO !== iso){
    state.caffeine.dateISO = iso;
    state.caffeine.mg = 0;
    state.caffeine.entries = [];
    saveState();
  }
}
function getCaffeineWarning(mg){
  if(mg > 400) return "Atenção: você ultrapassou a faixa geral de referência frequentemente usada para adultos saudáveis.";
  if(mg >= 300) return "Fique atento a palpitação, tremor, ansiedade e possível piora do sono, especialmente se o consumo estiver perto da noite.";
  return "";
}
function renderCaffeineEntries(){
  const root = $("#cafEntries");
  if(!root) return;
  const entries = state.caffeine.entries || [];
  root.innerHTML = "";
  if(!entries.length){
    root.textContent = "Nenhum registro ainda.";
    return;
  }
  entries.forEach(entry => {
    const div = document.createElement("div");
    div.className = "entryItem";
    div.innerHTML = `<div><strong>${entry.label}</strong><div class="entryMeta">${entry.qtyText}</div></div><div><strong>${entry.totalMg} mg</strong></div>`;
    root.appendChild(div);
  });
}
function refreshCaffeineDayUI(){
  ensureCaffeineDate();
  const mg = Number(state.caffeine.mg || 0);
  const out = $("#cafDayOut");
  if(out) out.textContent = `${mg} mg`;
  const fill = $("#cafProgressFill");
  if(fill){
    const pct = Math.min((mg / 400) * 100, 100);
    fill.style.width = `${pct}%`;
  }
  renderCaffeineEntries();
}
function updateCaffeineSourceUI(){
  const isCustom = $("#cafSource").value === "custom";
  $("#cafCustomWrap").classList.toggle("hidden", !isCustom);
}
function calcCut(){
  const bt = $("#bedTime").value;
  const cut = Number($("#cutHours").value || 8);
  const out = $("#cutOut");

  if(!bt){
    out.textContent = "Informe a hora em que pretende dormir para calcular.";
    return;
  }

  const [hh, mm] = bt.split(":").map(Number);
  const bed = new Date();
  bed.setHours(hh, mm, 0, 0);

  const limit = new Date(bed.getTime() - cut * 60 * 60 * 1000);
  const lh = String(limit.getHours()).padStart(2, "0");
  const lm = String(limit.getMinutes()).padStart(2, "0");

  out.textContent = `Se pretende dormir às ${bt}, tente parar a cafeína até aproximadamente ${lh}:${lm} (janela de ${cut}h).`;
}
function addCaffeineSource(){
  ensureCaffeineDate();
  const key = $("#cafSource").value;
  const qty = Number($("#cafQty").value || 1);
  let mgBase = 0;
  let label = "";

  if(key === "custom"){
    mgBase = Number($("#cafCustomMg").value || 0);
    label = "Valor manual";
    if(!Number.isFinite(mgBase) || mgBase <= 0){
      $("#cutOut").textContent = "Informe um valor manual válido em miligramas para registrar.";
      return;
    }
  }else{
    const item = CAFFEINE_SOURCES[key];
    mgBase = item.mg;
    label = item.label;
  }

  const totalMg = Math.round(mgBase * qty);
  state.caffeine.mg += totalMg;
  state.caffeine.entries.unshift({
    label,
    qtyText: qty === 1 ? "1 unidade" : `${String(qty).replace(".", ",")} unidade(s)`,
    totalMg
  });
  saveState();
  refreshCaffeineDayUI();

  const warning = getCaffeineWarning(state.caffeine.mg);
  $("#cutOut").textContent = warning
    ? `Registro adicionado: ${label} (${totalMg} mg). ${warning}`
    : `Registro adicionado: ${label} (${totalMg} mg).`;
}
function clearCaffeineDay(){
  state.caffeine = { dateISO: todayISO(), mg: 0, entries: [] };
  saveState();
  refreshCaffeineDayUI();
  $("#cutOut").textContent = "Consumo do dia zerado.";
}

function initTopActions(){
  $("#btnReset").addEventListener("click", () => {
    const ok = confirm("Isso apaga as marcações salvas neste dispositivo. Continuar?");
    if(!ok) return;
    state = structuredClone(DEFAULT_STATE);
    saveState();
    location.reload();
  });

  $("#btnTop").addEventListener("click", scrollTopSmooth);
  $("#scrollTop").addEventListener("click", scrollTopSmooth);
}

function hydrateUI(){
  $$(".navItem").forEach(btn => btn.addEventListener("click", () => setActiveView(btn.dataset.view)));

  $("#btnMenu").addEventListener("click", openDrawer);
  $("#btnClose").addEventListener("click", closeDrawer);
  $("#overlay").addEventListener("click", closeDrawer);

  $("#qHours").value = state.quick.hours ?? "";
  $("#qAwakenings").value = state.quick.awakenings ?? 0;
  $("#qDemand").value = state.quick.demand ?? "media";
  $("#qStress").value = state.quick.stress ?? "medio";
  $("#qCafLate").checked = !!state.quick.cafLate;
  $("#qPain").checked = !!state.quick.pain;

  $("#btnCalcNow").addEventListener("click", updateDashboard);
  $("#btnGoSleep").addEventListener("click", () => setActiveView("sleep"));
  $("#btnGoNap").addEventListener("click", () => setActiveView("nap"));

  renderChecklist();
  initNap();
  initBreath();

  $("#btnGenTraining").addEventListener("click", genTraining);
  $("#btnToggleExplain").addEventListener("click", () => {
    const box = $("#exerciseHelp");
    box.classList.toggle("hidden");
    $("#btnToggleExplain").textContent = box.classList.contains("hidden")
      ? "Ver explicação dos exercícios"
      : "Ocultar explicação dos exercícios";
  });

  $("#cafSource").addEventListener("change", updateCaffeineSourceUI);
  $("#btnAddCafSource").addEventListener("click", addCaffeineSource);
  $("#btnCalcCut").addEventListener("click", calcCut);
  $("#btnClearCafLog").addEventListener("click", clearCaffeineDay);
  updateCaffeineSourceUI();
  refreshCaffeineDayUI();

  const initialView = state.ui.activeView || "home";
  setActiveView(initialView);
  refreshSidebar();
  updateDashboard();
  calcCut();
}

document.addEventListener("DOMContentLoaded", () => {
  initTopActions();
  hydrateUI();
});
