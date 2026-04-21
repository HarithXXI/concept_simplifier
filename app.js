import { GoogleGenAI } from "@google/genai";

/* =========================================
   SIMPLE SAMOSA — APP LOGIC
   Gemini API integration + UI management
   ========================================= */

'use strict';

// ── DOM References ──────────────────────────────────────────────────────────
const conceptInput       = document.getElementById('concept-input');
const charCount          = document.getElementById('char-count');
const simplifyBtn        = document.getElementById('simplify-btn');
const clearBtn           = document.getElementById('clear-btn');
const retryBtn           = document.getElementById('retry-btn');
const copyBtn            = document.getElementById('copy-btn');
const newSearchBtn       = document.getElementById('new-search-btn');
const chips              = document.querySelectorAll('.chip');
const examplePills       = document.querySelectorAll('.example-pill');
const envIndicator       = document.getElementById('env-indicator');

const loadingState       = document.getElementById('loading-state');
const errorState         = document.getElementById('error-state');
const errorMessage       = document.getElementById('error-message');
const resultContainer    = document.getElementById('result-container');
const resultTopic        = document.getElementById('result-topic');

const definitionContent  = document.getElementById('definition-content');
const termsContent       = document.getElementById('terms-content');
const explanationContent = document.getElementById('explanation-content');
const pointsContent      = document.getElementById('points-content');
const exampleContent     = document.getElementById('example-content');

const toast              = document.getElementById('toast');

// ── State ───────────────────────────────────────────────────────────────────
let apiKey = '';

// Check both AI Studio (process.env) and Vite/Vercel (import.meta.env)
try {
  if (typeof process !== 'undefined' && process.env.GEMINI_API_KEY) {
    apiKey = process.env.GEMINI_API_KEY;
  } else if (import.meta.env && import.meta.env.VITE_GEMINI_API_KEY) {
    apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  }
} catch (e) {
  console.warn('Environment variable check encountered an error:', e.message);
}

let lastTopic = '';
let selectedEnv = null;
let toastTimer = null;
let loaderInterval = null;

let aiClient = null;
function getAI() {
  if (!aiClient && apiKey) {
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

// ── Init ────────────────────────────────────────────────────────────────────
(function init() {
  updateCharCount();
})();

// ── Character Counter ────────────────────────────────────────────────────────
conceptInput.addEventListener('input', updateCharCount);
function updateCharCount() {
  const len = conceptInput.value.length;
  charCount.textContent = `${len} / 2000`;
  charCount.style.color = len > 1800 ? '#ff8080' : len > 1500 ? '#ffb850' : '';
}

// ── Field Pills / Environments ──────────────────────────────────────────────
examplePills.forEach(pill => {
  pill.addEventListener('click', () => {
    const rawText = pill.textContent.trim();
    // Regex to separate emoji and label
    const emojiMatch = rawText.match(/[\u{1F300}-\u{1F9FF}]|[\u{2700}-\u{27BF}]|[\u{2600}-\u{26FF}]/gu);
    const emoji = emojiMatch ? emojiMatch[0] : '🌐';
    const envName = rawText.replace(emoji, '').trim();
    
    // Toggle logic
    if (selectedEnv === envName) {
      selectedEnv = null;
      pill.classList.remove('active');
      clearEnv();
      showToast('🌍 Switched to General Mode', 'success');
    } else {
      selectedEnv = envName;
      examplePills.forEach(p => p.classList.remove('active'));
      pill.classList.add('active');
      setEnv(emoji, envName);
      showToast(`⚡ Environment: ${envName} Active`, 'success');
    }
    
    // Update Placeholder
    conceptInput.placeholder = selectedEnv 
      ? `Ask anything about ${selectedEnv}...` 
      : "e.g., Quantum entanglement, Blockchain technology, Cognitive dissonance...";
      
    // UI Feedback
    conceptInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    conceptInput.focus();
  });
});

function setEnv(emoji, name) {
  envIndicator.innerHTML = `
    <div class="environment-badge">
      <span>${emoji}</span>
      <span>${name} Mode Active</span>
    </div>
  `;
}

function clearEnv() {
  envIndicator.innerHTML = '';
}

// ── Quick Chips ──────────────────────────────────────────────────────────────
chips.forEach(chip => {
  chip.addEventListener('click', () => {
    const topic = chip.dataset.topic;
    conceptInput.value = topic;
    updateCharCount();
    chips.forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    runSimplify(topic);
  });
});

// ── Clear Button ─────────────────────────────────────────────────────────────
clearBtn.addEventListener('click', () => {
  conceptInput.value = '';
  updateCharCount();
  chips.forEach(c => c.classList.remove('active'));
  hideAll();
  conceptInput.focus();
});

// ── New Search ───────────────────────────────────────────────────────────────
newSearchBtn.addEventListener('click', () => {
  hideAll();
  conceptInput.value = '';
  updateCharCount();
  chips.forEach(c => c.classList.remove('active'));
  conceptInput.focus();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ── Retry Button ─────────────────────────────────────────────────────────────
retryBtn.addEventListener('click', () => {
  if (lastTopic) runSimplify(lastTopic);
});

// ── Simplify Button ──────────────────────────────────────────────────────────
simplifyBtn.addEventListener('click', () => {
  const topic = conceptInput.value.trim();
  if (!topic) {
    showToast('💡 Please enter a concept first', 'error');
    conceptInput.focus();
    return;
  }
  runSimplify(topic);
});

// Also trigger on Ctrl+Enter
conceptInput.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') simplifyBtn.click();
});

// ── Copy Button ───────────────────────────────────────────────────────────────
copyBtn.addEventListener('click', async () => {
  const sections = [
    { label: '📖 DEFINITION', el: definitionContent },
    { label: '🔑 KEY TERMS', el: termsContent },
    { label: '💡 SIMPLIFIED EXPLANATION', el: explanationContent },
    { label: '🎯 KEY POINTS', el: pointsContent },
    { label: '🌍 REAL-WORLD EXAMPLE', el: exampleContent },
  ];
  const text = [
    `CONCEPT SIMPLIFIER — ${lastTopic.toUpperCase()}`,
    '='.repeat(50),
    '',
    ...sections.map(s => `${s.label}\n${'─'.repeat(30)}\n${s.el.innerText}\n`),
    '─'.repeat(50),
    'Generated by Concept Simplifier',
  ].join('\n');

  try {
    await navigator.clipboard.writeText(text);
    copyBtn.querySelector('.copy-label').textContent = '✓ Copied!';
    showToast('📋 Copied to clipboard!', 'success');
    setTimeout(() => { copyBtn.querySelector('.copy-label').textContent = 'Copy All'; }, 2000);
  } catch {
    showToast('⚠️ Could not copy to clipboard', 'error');
  }
});

// ── Core: Gemini API Call ─────────────────────────────────────────────────────
async function runSimplify(topic) {
  lastTopic = topic;

  setLoading(true);
  hideAll();
  loadingState.hidden = false;
  startLoaderAnimation();

  try {
    const ai = getAI();
    if (!ai) throw new Error('API key is missing.');

    const envContext = selectedEnv ? `Context: This query is within the subject of "${selectedEnv}". Reframe everything from that specific perspective.` : '';

    const systemPrompt = `You are an expert educator. Provide clear, concise, and accurate explanations. 
${envContext}
You MUST return your response in a valid JSON format with these exact keys:
1. "definition": A 1-2 sentence concise definition.
2. "terms": An array of objects, each with "name" and "def" (brief description).
3. "explanation": A clear, simple analogy or explanation for a 10-year-old.
4. "points": An array of strings representing core facts.
5. "example": A practical real-world scenario string.

CRITICAL: Return ONLY the JSON object. No Markdown, no backticks, no wrap around. No explanations before or after the JSON.`;

    const userPrompt = `Explain the topic: ${topic}`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: userPrompt,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.3,
        responseMimeType: "application/json",
      }
    });

    const rawText = response.text || '';
    if (!rawText) throw new Error('No response content received from the AI.');

    let parsed;
    try {
      // Attempt to clean JSON if model included markdown backticks
      let cleanJson = rawText;
      if (cleanJson.includes('```json')) {
        cleanJson = cleanJson.split('```json')[1].split('```')[0];
      } else if (cleanJson.includes('```')) {
        cleanJson = cleanJson.split('```')[1].split('```')[0];
      }
      
      parsed = JSON.parse(cleanJson.trim());
      // Basic normalization
      if (typeof parsed.terms === 'string') parsed.terms = [];
      if (typeof parsed.points === 'string') parsed.points = [];
    } catch (e) {
      // Fallback parser if JSON fails
      parsed = parseResponse(rawText);
    }
    
    renderResults(topic, parsed);

    stopLoaderAnimation();
    loadingState.hidden = true;
    resultContainer.hidden = false;
    resultContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });
    showToast('✨ Explanation ready!', 'success');

  } catch (err) {
    stopLoaderAnimation();
    loadingState.hidden = true;
    showError(friendlyError(err.message));
  } finally {
    setLoading(false);
  }
}

// ── Response Parser ───────────────────────────────────────────────────────────
function parseResponse(text) {
  const result = {
    definition:  '',
    terms:       [],
    explanation: '',
    points:      [],
    example:     '',
  };

  // Pre-clean everything to strip markdown characters
  const cleanMarkup = (t) => t.replace(/[*#_\`>]/g, '').trim();
  const cleanText = cleanMarkup(text);

  // Section markers
  const markers = [
    { key: 'definition',  marker: '[DEFINITION]' },
    { key: 'terms',       marker: '[KEY_TERMS]' },
    { key: 'explanation', marker: '[SIMPLE_EXPLANATION]' },
    { key: 'points',      marker: '[CORE_POINTS]' },
    { key: 'example',     marker: '[PRACTICAL_EXAMPLE]' }
  ];

  // Find offsets of each marker (case-insensitive)
  const positions = markers.map(m => {
    // Escape brackets for regex literal match
    const escapedMarker = m.marker.replace(/[\[\]]/g, '\\$&');
    const regex = new RegExp(escapedMarker, 'i');
    const match = cleanText.match(regex);
    return {
      ...m,
      index: match ? match.index : -1,
      matchLength: match ? match[0].length : 0
    };
  }).filter(p => p.index !== -1).sort((a, b) => a.index - b.index);

  positions.forEach((p, i) => {
    const start = p.index + p.matchLength;
    const end = positions[i + 1] ? positions[i + 1].index : cleanText.length;
    let body = cleanText.slice(start, end).trim();

    switch(p.key) {
      case 'definition':  
        result.definition = body.replace(/^(Definition|Concept)[:\s-]*/i, ''); 
        break;
      case 'terms':       
        result.terms = parseTerms(body); 
        break;
      case 'explanation': 
        result.explanation = body.replace(/^(Explanation|Simple Explanation|Analogy)[:\s-]*/i, ''); 
        break;
      case 'points':      
        result.points = parseBullets(body.replace(/^(Key Points|Core Points|Points)[:\s-]*/i, '')); 
        break;
      case 'example':     
        result.example = body.replace(/^(Example|Real-world Example)[:\s-]*/i, ''); 
        break;
    }
  });

  // Fallback: if parsing produced nothing, put raw text in explanation
  if (!result.definition && !result.explanation) {
    result.explanation = cleanText;
  }

  return result;
}

function parseTerms(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const terms = [];
  lines.forEach(line => {
    // Skip logical 'header' lines that don't contain a colon or dash
    if (!/[:\—–]/.test(line)) return;
    
    // Support formats like "[Term]: Definition", "Term: Definition", "- Term: Definition"
    const m = line.match(/^[-•*]?\s*(?:\[([^\]]+)\]|([^:]+))[:\—–]\s*(.+)$/);
    if (m) {
      const name = (m[1] || m[2]).trim();
      const def = m[3].trim();
      if (name && def) terms.push({ name, def });
    }
  });
  return terms;
}

function parseBullets(text) {
  return text
    .split('\n')
    .map(l => l.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean);
}

// ── Render ────────────────────────────────────────────────────────────────────
function renderResults(topic, parsed) {
  resultTopic.textContent = topic;

  // Helper to make text eye-catching
  const eyeCatch = (text) => {
    const escaped = escHtml(text);
    return escaped
      // Highlight Capitalized Phrases (2 or more words)
      .replace(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)/g, '<span class="text-highlight">$1</span>')
      // Highlight text between quotes (handles &quot; from escHtml)
      .replace(/&quot;(.*?)&quot;/g, '<span class="text-quote">&quot;$1&quot;</span>');
  };

  // 1. Definition
  definitionContent.innerHTML = parsed.definition
    ? `<p class="dynamic-text">${eyeCatch(parsed.definition)}</p>`
    : '<p><em>No definition extracted.</em></p>';

  // 2. Key Terms
  if (parsed.terms.length) {
    const dl = document.createElement('dl');
    dl.className = 'terms-dl';
    parsed.terms.forEach(t => {
      const div = document.createElement('div');
      div.className = 'term-group';
      div.innerHTML = `
        <dt class="term-name">${escHtml(t.name)}</dt>
        ${t.def ? `<dd class="term-def">${eyeCatch(t.def)}</dd>` : ''}
      `;
      dl.appendChild(div);
    });
    termsContent.innerHTML = '';
    termsContent.appendChild(dl);
  } else {
    termsContent.innerHTML = '<p><em>No key terms extracted.</em></p>';
  }

  // 3. Simplified Explanation
  explanationContent.innerHTML = parsed.explanation
    ? parsed.explanation.split('\n').filter(Boolean).map(p => `<p class="dynamic-text">${eyeCatch(p)}</p>`).join('')
    : '<p><em>No explanation extracted.</em></p>';

  // 4. Key Points
  if (parsed.points.length) {
    const ul = document.createElement('ul');
    ul.className = 'points-list';
    parsed.points.forEach(pt => {
      const li = document.createElement('li');
      li.className = 'point-item';
      li.innerHTML = `<span class="point-bullet" aria-hidden="true"></span><span class="dynamic-text">${eyeCatch(pt)}</span>`;
      ul.appendChild(li);
    });
    pointsContent.innerHTML = '';
    pointsContent.appendChild(ul);
  } else {
    pointsContent.innerHTML = '<p><em>No key points extracted.</em></p>';
  }

  // 5. Example
  exampleContent.innerHTML = parsed.example
    ? parsed.example.split('\n').filter(Boolean).map(p => `<p class="dynamic-text">${eyeCatch(p)}</p>`).join('')
    : '<p><em>No example extracted.</em></p>';
}

// ── Loader Steps Animation ────────────────────────────────────────────────────
function startLoaderAnimation() {
  const steps = ['step-1','step-2','step-3','step-4'];
  let current = 0;
  
  // Reset all steps
  steps.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.classList.remove('active', 'completed');
    }
  });

  // Initial active step
  document.getElementById(steps[0])?.classList.add('active');

  loaderInterval = setInterval(() => {
    const currentEl = document.getElementById(steps[current]);
    if (currentEl) {
      currentEl.classList.remove('active');
      currentEl.classList.add('completed');
    }
    
    current = (current + 1);
    
    // If we've reached the end, reset but keep it smooth
    if (current >= steps.length) {
      current = 0;
      steps.forEach(id => document.getElementById(id)?.classList.remove('completed'));
    }
    
    const nextEl = document.getElementById(steps[current]);
    if (nextEl) {
      nextEl.classList.add('active');
    }
  }, 1000);
}
function stopLoaderAnimation() {
  if (loaderInterval) { clearInterval(loaderInterval); loaderInterval = null; }
}

// ── UI Helpers ────────────────────────────────────────────────────────────────
function setLoading(on) {
  simplifyBtn.disabled = on;
  simplifyBtn.classList.toggle('loading', on);
}

function hideAll() {
  loadingState.hidden = true;
  errorState.hidden   = true;
  resultContainer.hidden = true;
}

function showError(msg) {
  errorMessage.textContent = msg;
  errorState.hidden = false;
  errorState.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function showToast(msg, type = 'success') {
  clearTimeout(toastTimer);
  toast.textContent = msg;
  toast.className = `toast toast--${type} show`;
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, 3200);
}

function friendlyError(msg) {
  if (!msg) return 'An unexpected error occurred. Please try again.';
  if (msg.includes('API_KEY_INVALID') || msg.includes('invalid') || msg.includes('key')) {
    return 'Invalid API key. Please check your Gemini API key and try again.';
  }
  if (msg.includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
    return 'API quota exceeded. Please wait a moment or check your plan limits.';
  }
  if (msg.includes('429')) return 'Too many requests. Please wait a moment and try again.';
  if (msg.includes('Failed to fetch') || msg.includes('network')) {
    return 'Network error. Please check your internet connection.';
  }
  return msg.length > 120 ? msg.slice(0, 120) + '…' : msg;
}

function escHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
