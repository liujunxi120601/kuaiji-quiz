// script.js — 核心交互逻辑

let state = {
  currentQuestions: [],
  currentIndex: 0,
  selectedOptions: [],     // 选中选项索引数组 [0,2]
  isAnswered: false,
  errors: [],
  answeredHistory: {}       // { questionId: { selected: [0], isCorrect: true/false } }
};

// ── DOM 引用 ──────────────────────────────────────────
const $ = id => document.getElementById(id);
const panelPractice = $('panel-practice');
const panelChapters = $('panel-chapters');
const panelErrors   = $('panel-errors');
const panelStats    = $('panel-stats');

// ── 初始化 ────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  state.errors = loadErrors();
  state.answeredHistory = loadHistory();

  // 加载题库
  await loadQuestions();

  // 默认进入刷题模式（全量乱序）
  state.currentQuestions = shuffleArray([...QUESTION_BANK]);
  renderQuestion();
  renderStats();

  // 绑定导航按钮
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // 绑定功能按钮
  $('btnPrev').addEventListener('click', prevQuestion);
  $('btnNext').addEventListener('click', nextQuestion);
  $('btnConfirm').addEventListener('click', confirmAnswer);
  $('btnClearErrors').addEventListener('click', clearErrors);
  $('btnReset').addEventListener('click', resetProgress);
});

// ── Tab 切换 ──────────────────────────────────────────
function switchTab(tab) {
  document.querySelectorAll('.nav-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.tab-panel').forEach(p =>
    p.classList.toggle('active', p.id === 'panel-' + tab));

  if (tab === 'practice') renderQuestion();
  if (tab === 'chapters') renderChapters();
  if (tab === 'errors')   renderErrors();
  if (tab === 'stats')    renderStats();
}

// ── 题目渲染 ──────────────────────────────────────────
function renderQuestion() {
  if (state.currentQuestions.length === 0) {
    $('questionText').textContent = '暂无题目，请先在章节模式中添加题目。';
    $('optionsList').innerHTML = '';
    return;
  }

  const q = state.currentQuestions[state.currentIndex];

  // 读取历史答题状态
  const history = state.answeredHistory[q.id];
  state.isAnswered = !!history;
  state.selectedOptions = history ? [...history.selected] : [];

  // 题目元信息
  $('questionMeta').innerHTML =
    `<span class="tag tag-chapter">${q.chapter}</span>` +
    `<span class="tag tag-type">${typeLabel(q.type)}</span>`;

  // 题目文本
  $('questionText').textContent = q.question;

  // 选项列表
  renderOptions(q);

  // 解析框（答题后显示）
  $('explanationBox').style.display = state.isAnswered ? 'block' : 'none';
  if (state.isAnswered) {
    $('explanationBox').innerHTML = `
      <div class="exp-header ${history && history.isCorrect ? 'exp-correct' : 'exp-wrong'}">
        ${history && history.isCorrect ? '✅ 回答正确' : '❌ 回答错误'}
      </div>
      <div class="exp-body">${q.explanation}</div>
    `;
  }

  // 进度条
  const answered = Object.keys(state.answeredHistory).length;
  const total = state.currentQuestions.length;
  const pct = total > 0 ? (answered / total * 100) : 0;
  $('progressBar').style.width = pct + '%';
  $('progressText').textContent = `${answered} / ${total}`;

  $('currentInfo').textContent = `第 ${state.currentIndex + 1} 题`;

  // 更新按钮状态
  $('btnConfirm').disabled = state.selectedOptions.length === 0 || state.isAnswered;
}

function renderOptions(q) {
  const container = $('optionsList');
  container.innerHTML = '';
  const letters = ['A', 'B', 'C', 'D'];

  q.options.forEach((opt, i) => {
    const btn = document.createElement('button');
    btn.className = 'option-item';
    btn.dataset.index = i;

    const isSelected = state.selectedOptions.includes(i);
    const history = state.answeredHistory[q.id];

    if (state.isAnswered) {
      const correctIdx = q.answer.map(a => letters.indexOf(a));
      const isCorrectOpt = correctIdx.includes(i);
      const isUserPick = history && history.selected.includes(i);

      btn.classList.add('disabled');
      if (isCorrectOpt)          btn.classList.add('correct');
      else if (isUserPick)        btn.classList.add('wrong');
    } else {
      if (isSelected) btn.classList.add('selected');
      btn.addEventListener('click', () => selectOption(i));
    }

    btn.innerHTML = `<span class="opt-marker">${isSelected ? '●' : '○'}</span><span class="opt-text">${opt}</span>`;
    container.appendChild(btn);
  });
}

// ── 选项点击 ──────────────────────────────────────────
function selectOption(index) {
  if (state.isAnswered) return;
  const q = state.currentQuestions[state.currentIndex];

  if (q.type === 'multiple') {
    // 多选：toggle
    const pos = state.selectedOptions.indexOf(index);
    if (pos >= 0) state.selectedOptions.splice(pos, 1);
    else          state.selectedOptions.push(index);
  } else {
    // 单选/判断：直接替换
    state.selectedOptions = [index];
  }

  renderOptions(q);
  $('btnConfirm').disabled = state.selectedOptions.length === 0;
}

// ── 确认答案 ──────────────────────────────────────────
function confirmAnswer() {
  if (state.isAnswered) return;
  const q = state.currentQuestions[state.currentIndex];
  const letters = ['A', 'B', 'C', 'D'];

  const userLetters = state.selectedOptions.map(i => letters[i]);
  const correctLetters = q.answer;

  const isCorrect = q.type === 'multiple'
    ? (userLetters.length === correctLetters.length &&
       userLetters.every(a => correctLetters.includes(a)))
    : (userLetters[0] === correctLetters[0]);

  // 记录历史
  state.answeredHistory[q.id] = {
    selected: [...state.selectedOptions],
    isCorrect
  };
  saveHistory(state.answeredHistory);

  // 错题本
  if (!isCorrect) {
    const exists = state.errors.find(e => e.id === q.id);
    if (!exists) {
      state.errors.push({ ...q, userAnswer: [...state.selectedOptions] });
      saveErrors(state.errors);
    }
  } else {
    // 做对了，从错题本移除
    state.errors = state.errors.filter(e => e.id !== q.id);
    saveErrors(state.errors);
  }

  state.isAnswered = true;
  renderQuestion();
  renderStats();
}

// ── 导航 ──────────────────────────────────────────────
function prevQuestion() {
  if (state.currentIndex > 0) {
    state.currentIndex--;
    renderQuestion();
  }
}

function nextQuestion() {
  if (state.currentIndex < state.currentQuestions.length - 1) {
    state.currentIndex++;
    renderQuestion();
  }
}

// ── 章节面板 ──────────────────────────────────────────
function renderChapters() {
  const list = $('chapterList');
  list.innerHTML = '';

  CHAPTERS.forEach(ch => {
    const questions = getQuestionsByChapter(ch);
    const done = questions.filter(q => state.answeredHistory[q.id]).length;
    const pct = questions.length > 0 ? Math.round(done / questions.length * 100) : 0;

    const card = document.createElement('div');
    card.className = 'chapter-card';
    card.innerHTML = `
      <div class="chapter-info">
        <div class="chapter-name">📂 ${ch}</div>
        <div class="chapter-progress">已做 ${done} / ${questions.length} 题</div>
      </div>
      <div class="chapter-progress-bar"><div class="chapter-progress-fill" style="width:${pct}%"></div></div>
      <button class="btn btn-sm" data-chapter="${ch}">开始练习</button>
    `;
    list.appendChild(card);

    card.querySelector('button').addEventListener('click', () => {
      state.currentQuestions = shuffleArray([...questions]);
      state.currentIndex = 0;
      switchTab('practice');
    });
  });
}

// ── 错题本 ────────────────────────────────────────────
function renderErrors() {
  const list = $('errorList');
  const empty = $('errorEmpty');
  const clearBtn = $('btnClearErrors');

  if (state.errors.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'block';
    clearBtn.style.display = 'none';
    return;
  }

  empty.style.display = 'none';
  clearBtn.style.display = 'block';
  list.innerHTML = '';

  const letters = ['A', 'B', 'C', 'D'];
  state.errors.forEach(q => {
    const userAns = (q.userAnswer || []).map(i => letters[i]).join('、');
    const correctAns = q.answer.join('、');

    const card = document.createElement('div');
    card.className = 'error-card';
    card.innerHTML = `
      <div class="error-q">${q.question}</div>
      <div class="error-detail">
        <span class="wrong-label">你的答案：${userAns}</span>
        <span class="correct-label">正确答案：${correctAns}</span>
      </div>
      <div class="exp-body">${q.explanation}</div>
    `;
    list.appendChild(card);
  });
}

function clearErrors() {
  if (!confirm('确定清空错题本？')) return;
  state.errors = [];
  saveErrors([]);
  renderErrors();
  renderStats();
}

// ── 统计面板 ──────────────────────────────────────────
function renderStats() {
  const total = Object.keys(state.answeredHistory).length;
  const correct = Object.values(state.answeredHistory).filter(h => h.isCorrect).length;
  const acc = total > 0 ? Math.round(correct / total * 100) : 0;
  const doneChapters = new Set(
    Object.keys(state.answeredHistory).map(id =>
      QUESTION_BANK.find(q => q.id === id)?.chapter
    ).filter(Boolean)
  ).size;

  $('statTotal').textContent = total;
  $('statCorrect').textContent = acc + '%';
  $('statErrors').textContent = state.errors.length;
  $('statChapters').textContent = doneChapters + ' / ' + CHAPTERS.length;
}

function resetProgress() {
  if (!confirm('确定重置所有进度？此操作不可恢复！')) return;
  localStorage.removeItem(PREFIX + 'answered');
  localStorage.removeItem(PREFIX + 'errors');
  state.answeredHistory = {};
  state.errors = [];
  renderErrors();
  renderStats();
  state.currentQuestions = shuffleArray([...QUESTION_BANK]);
  state.currentIndex = 0;
  renderQuestion();
}

// ── 工具函数 ──────────────────────────────────────────
function typeLabel(type) {
  return { single: '单选题', multiple: '多选题', truefalse: '判断题' }[type] || '单选题';
}
