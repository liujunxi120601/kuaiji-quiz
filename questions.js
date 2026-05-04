// questions.js — 题库数据加载层
// 数据与逻辑分离，支持独立替换 JSON 文件

let QUESTION_BANK = [];
let CHAPTERS = [];
let _chapterMap = {};

const PREFIX = 'acc_'; // localStorage 前缀，避免与其他应用冲突

/**
 * 加载所有题库 JSON 文件，合并到 QUESTION_BANK
 */
async function loadQuestions() {
  const overlay = document.getElementById('loadingOverlay');
  overlay.style.display = 'flex';

  try {
    const idxResp = await fetch('data/question_index.json');
    const index = await idxResp.json();

    const fetched = await Promise.all(
      index.files.map(async (entry) => {
        try {
          const resp = await fetch(entry.file);
          if (!resp.ok) return [];
          const data = await resp.json();
          return Array.isArray(data) ? data : (data.questions || []);
        } catch (e) {
          console.warn(`加载失败: ${entry.file}`, e);
          return [];
        }
      })
    );

    QUESTION_BANK = fetched.flat();
    CHAPTERS = [...new Set(QUESTION_BANK.map(q => q.chapter))];
    CHAPTERS.forEach(ch => {
      _chapterMap[ch] = QUESTION_BANK.filter(q => q.chapter === ch);
    });

    console.log(`✅ 题库加载完成：${QUESTION_BANK.length} 题，${CHAPTERS.length} 章`);
  } catch (e) {
    console.error('题库加载失败:', e);
  } finally {
    overlay.style.display = 'none';
  }
}

function getQuestionsByChapter(chapter) {
  return _chapterMap[chapter] || [];
}

function shuffleArray(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 存取 localStorage
function saveErrors(errors) {
  localStorage.setItem(PREFIX + 'errors', JSON.stringify(errors));
}

function loadErrors() {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + 'errors') || '[]');
  } catch { return []; }
}

function saveHistory(history) {
  localStorage.setItem(PREFIX + 'answered', JSON.stringify(history));
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + 'answered') || '{}');
  } catch { return {}; }
}
