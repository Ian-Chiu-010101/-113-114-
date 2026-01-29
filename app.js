// Simple static quiz app (GitHub Pages friendly)
const DATA_URL = './data/questions.json';

// localStorage keys
const LS_WRONG = 'medQuiz_wrongPool_v1';
const LS_STATS = 'medQuiz_sessionStats_v1';

let db = null;
let currentQuestion = null;
let currentPool = []; // filtered pool of question ids
let currentMode = 'all';
let currentExam = 'ALL';

const el = (id) => document.getElementById(id);

function loadJSON(url) {
  return fetch(url, { cache: 'no-store' }).then(r => {
    if (!r.ok) throw new Error('Failed to load ' + url);
    return r.json();
  });
}

function getWrongPool() {
  try { return JSON.parse(localStorage.getItem(LS_WRONG) || '[]'); }
  catch { return []; }
}
function setWrongPool(arr) {
  localStorage.setItem(LS_WRONG, JSON.stringify(Array.from(new Set(arr))));
}
function getSessionStats() {
  try { return JSON.parse(localStorage.getItem(LS_STATS) || '{"answered":0,"correct":0}'); }
  catch { return { answered:0, correct:0 }; }
}
function setSessionStats(stats) {
  localStorage.setItem(LS_STATS, JSON.stringify(stats));
}

function uniqueExams(questions) {
  const exams = new Set(questions.map(q => q.exam));
  return ['ALL', ...Array.from(exams).sort()];
}

function buildPool() {
  const questions = db.questions;
  const wrong = new Set(getWrongPool());

  let filtered = questions;
  if (currentExam !== 'ALL') filtered = filtered.filter(q => q.exam === currentExam);
  if (currentMode === 'wrong') filtered = filtered.filter(q => wrong.has(q.id));

  currentPool = filtered.map(q => q.id);
  updateWrongListUI();
}

function pickRandomQuestion() {
  if (!currentPool.length) return null;
  const id = currentPool[Math.floor(Math.random() * currentPool.length)];
  return db.questions.find(q => q.id === id) || null;
}

function renderQuestion(q) {
  currentQuestion = q;
  el('qMeta').textContent = `${q.exam}｜第 ${q.qnum} 題`;
  el('qSource').textContent = `${q.source.question_pdf} / ${q.source.answer_pdf}`;
  el('qStem').textContent = q.stem;

  const form = el('optionsForm');
  form.innerHTML = '';
  const opts = ['A','B','C','D'];
  opts.forEach(k => {
    const text = (q.options && q.options[k]) ? q.options[k] : '';
    const label = document.createElement('label');
    label.className = 'option';
    label.innerHTML = `<input type="radio" name="opt" value="${k}" /> <div><b>${k}.</b> <span style="white-space:pre-wrap">${escapeHTML(text)}</span></div>`;
    form.appendChild(label);
  });

  setFeedback('');
}

function escapeHTML(s) {
  return String(s)
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'",'&#039;');
}

function selectedOption() {
  const checked = document.querySelector('input[name="opt"]:checked');
  return checked ? checked.value : null;
}

function setFeedback(msg, cls='') {
  const fb = el('feedback');
  fb.className = 'feedback' + (cls ? ' ' + cls : '');
  fb.textContent = msg;
}

function markWrong(id) {
  const pool = getWrongPool();
  if (!pool.includes(id)) pool.push(id);
  setWrongPool(pool);
  updateStatsUI();
  updateWrongListUI();
}

function unmarkWrong(id) {
  const pool = getWrongPool().filter(x => x !== id);
  setWrongPool(pool);
  updateStatsUI();
  updateWrongListUI();
}

function isCorrectAnswer(q, choice) {
  if (!q.accepted || !q.accepted.length) return null; // special/unknown
  return q.accepted.includes(choice);
}

function showAnswer(q) {
  if (!q.accepted || !q.accepted.length) {
    setFeedback('此題在官方答案中屬於「特殊給分／多選接受／未提供單一正解」(答案表以 # 標示)。建議以原始公告備註為準。', 'bad');
    return;
  }
  setFeedback(`正解：${q.accepted.join(' / ')}`, 'ok');
}

function checkAnswer() {
  if (!currentQuestion) return;
  const choice = selectedOption();
  if (!choice) {
    setFeedback('請先選擇一個選項。');
    return;
  }
  const result = isCorrectAnswer(currentQuestion, choice);

  const stats = getSessionStats();
  stats.answered += 1;

  if (result === true) {
    stats.correct += 1;
    setSessionStats(stats);
    setFeedback(`✅ 正確！正解：${currentQuestion.accepted.join(' / ')}`, 'ok');
    // If it was in wrong pool, let user decide to remove (do not auto-remove)
  } else if (result === false) {
    setSessionStats(stats);
    setFeedback(`❌ 錯誤。你的答案：${choice}；正解：${currentQuestion.accepted.join(' / ')}`, 'bad');
    markWrong(currentQuestion.id);
  } else {
    // special: unknown/ambiguous
    setSessionStats(stats);
    setFeedback(`此題屬於特殊給分／多選接受／未提供單一正解（答案表 #）。你的答案：${choice}。請參考公告備註。`, 'bad');
    markWrong(currentQuestion.id);
  }

  updateStatsUI();
}

function updateStatsUI() {
  const stats = getSessionStats();
  const wrongPool = getWrongPool();

  el('statAnswered').textContent = stats.answered;
  el('statCorrect').textContent = stats.correct;
  el('statAcc').textContent = stats.answered ? Math.round((stats.correct / stats.answered) * 100) + '%' : '0%';
  el('statWrongPool').textContent = wrongPool.length;
}

function updateWrongListUI() {
  const container = el('wrongList');
  const wrongPool = getWrongPool();
  if (!db) return;

  if (!wrongPool.length) {
    container.innerHTML = '<div style="color:#666">目前沒有錯題。</div>';
    return;
  }

  // show only current exam if filtered, else show all
  let ids = wrongPool;
  if (currentExam !== 'ALL') {
    ids = ids.filter(id => id.startsWith(String(db.questions.find(q=>q.id===id)?.year || '').slice(0,3)));
  }

  const items = ids
    .map(id => db.questions.find(q => q.id === id))
    .filter(Boolean)
    .sort((a,b) => (a.exam+b.qnum).localeCompare(b.exam+b.qnum));

  container.innerHTML = '';
  items.forEach(q => {
    const div = document.createElement('div');
    div.className = 'wrong-item';
    div.innerHTML = `
      <div class="top">
        <div>${q.exam}｜第 ${q.qnum} 題</div>
        <div>
          <button data-act="go" data-id="${q.id}">跳到此題</button>
          <button data-act="rm" data-id="${q.id}">從錯題池移除</button>
        </div>
      </div>
      <div style="white-space:pre-wrap">${escapeHTML(q.stem).slice(0,200)}${q.stem.length>200?'…':''}</div>
    `;
    container.appendChild(div);
  });

  container.querySelectorAll('button[data-act]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const act = btn.getAttribute('data-act');
      if (act === 'rm') {
        unmarkWrong(id);
        buildPool();
      } else if (act === 'go') {
        const q = db.questions.find(x => x.id === id);
        if (q) renderQuestion(q);
      }
    });
  });
}

function exportWrongPool() {
  const data = {
    exported_at: new Date().toISOString(),
    wrongPool: getWrongPool(),
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'wrong_pool.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function importWrongPool(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const pool = Array.isArray(data) ? data : (data.wrongPool || []);
      if (!Array.isArray(pool)) throw new Error('bad format');
      setWrongPool(pool);
      updateStatsUI();
      buildPool();
    } catch (e) {
      alert('匯入失敗：JSON 格式不正確');
    }
  };
  reader.readAsText(file, 'utf-8');
}

function bindUI() {
  el('btnRandom').addEventListener('click', () => {
    const q = pickRandomQuestion();
    if (q) renderQuestion(q);
  });
  el('btnNext').addEventListener('click', () => {
    const q = pickRandomQuestion();
    if (q) renderQuestion(q);
  });
  el('btnCheck').addEventListener('click', checkAnswer);
  el('btnShowAnswer').addEventListener('click', () => currentQuestion && showAnswer(currentQuestion));

  el('btnResetSession').addEventListener('click', () => {
    setSessionStats({ answered:0, correct:0 });
    updateStatsUI();
  });

  el('btnClearWrongPool').addEventListener('click', () => {
    if (!confirm('確定要清空錯題池？（此操作無法復原）')) return;
    setWrongPool([]);
    updateStatsUI();
    buildPool();
  });

  el('btnExportWrong').addEventListener('click', exportWrongPool);

  el('importWrong').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) importWrongPool(file);
    e.target.value = '';
  });

  el('examFilter').addEventListener('change', (e) => {
    currentExam = e.target.value;
    buildPool();
    const q = pickRandomQuestion();
    if (q) renderQuestion(q);
  });

  el('modeSelect').addEventListener('change', (e) => {
    currentMode = e.target.value;
    buildPool();
    const q = pickRandomQuestion();
    if (q) renderQuestion(q);
  });
}

async function main() {
  // Prefer loading JSON via fetch (works on GitHub Pages / any web server).
  // If fetch fails (common on file://), fall back to window.QUESTION_BANK (preloaded via questions.js).
  try {
    db = await loadJSON(DATA_URL);
  } catch (e) {
    if (window.QUESTION_BANK && window.QUESTION_BANK.questions) {
      console.warn('Fetch failed; using embedded QUESTION_BANK fallback.', e);
      db = window.QUESTION_BANK;
    } else {
      throw e;
    }
  }

  // exam dropdown
  const exams = uniqueExams(db.questions);
  const sel = el('examFilter');
  sel.innerHTML = exams.map(x => `<option value="${x}">${x === 'ALL' ? '全部' : x}</option>`).join('');

  bindUI();
  updateStatsUI();
  buildPool();

  const first = pickRandomQuestion();
  if (first) renderQuestion(first);
  else setFeedback('目前題庫為空。');
}

main().catch(err => {
  console.error(err);
  // Common causes:
  // 1) Opened via file:// (browser blocks fetch for local files)
  // 2) data/questions.json not present at the served path (404)
  if (location && location.protocol === 'file:') {
    setFeedback(
      '載入題庫失敗：你現在是用「直接開啟檔案(file://)」方式打開，瀏覽器會擋住 fetch 讀取 JSON。\n\n' +
      '解法（擇一）：\n' +
      '1) 在此資料夾開啟終端機：python -m http.server 8000，再開 http://localhost:8000\n' +
      '2) 用 VS Code 的 Live Server\n\n' +
      '原始錯誤：' + String(err)
    );
  } else {
    setFeedback(
      '載入題庫失敗：可能是 data/questions.json 路徑不存在或被擋（可打開 DevTools → Network 看是否 404）。\n\n' +
      '原始錯誤：' + String(err)
    );
  }
});
