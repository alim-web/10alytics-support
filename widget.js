(() => {
  'use strict';

  const ORANGE = '#DA6727';
  const STORAGE_SESSION = '10alytics_support_v3_session';
  const STORAGE_MESSAGES = '10alytics_support_v3_messages';
  const STORAGE_CONVERSATIONS = '10alytics_support_v3_conversations';

  const params = new URLSearchParams(window.location.search);
  const apiUrl = params.get('api') || window.TenAlyticsWidgetConfig?.apiUrl || 'https://myspace.aiagencylondon.com/webhook/support-chat-v3';
  const welcomeMessage = params.get('welcome') || 'Hi 👋 Welcome to the 10Alytics Help Centre. Browse a support topic below or ask me your own question.';

  const $ = (id) => document.getElementById(id);
  const historyScreen = $('historyScreen');
  const chatScreen = $('chatScreen');
  const conversationList = $('conversationList');
  const historyEmpty = $('historyEmpty');
  const messagesEl = $('messages');
  const typingRow = $('typingRow');
  const composer = $('composer');
  const input = $('messageInput');
  const sendButton = $('sendButton');
  const escalationBanner = $('escalationBanner');
  const menuPopover = $('menuPopover');
  const quickQuestions = $('quickQuestions');
  const viewer = $('imageViewer');

  let sessionId = readStorage(STORAGE_SESSION) || '';
  let messages = loadJSON(STORAGE_MESSAGES, []);
  let conversations = loadJSON(STORAGE_CONVERSATIONS, []);
  let status = conversations.find(c => c.sessionId === sessionId)?.status || 'open';
  let sending = false;

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (_) { return null; }
  }

  function loadJSON(key, fallback) {
    try { return JSON.parse(readStorage(key) || 'null') ?? fallback; }
    catch (_) { return fallback; }
  }

  function saveState() {
    const conv = conversations.find(c => c.sessionId === sessionId);
    if (conv) { conv.messages = messages; conv.status = status; }
    try {
      localStorage.setItem(STORAGE_MESSAGES, JSON.stringify(messages));
      localStorage.setItem(STORAGE_CONVERSATIONS, JSON.stringify(conversations));
      if (sessionId) localStorage.setItem(STORAGE_SESSION, sessionId);
    } catch (_) { /* storage may be blocked in an embedded iframe */ }
  }

  function newSessionId() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID().replaceAll('-', '');
    return `10a_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  }

  function formatTime(date = new Date()) {
    return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(date);
  }

  function formatDate(date = new Date()) {
    return new Intl.DateTimeFormat([], { month: 'short', day: 'numeric' }).format(date);
  }

  function escapeHtml(value = '') {
    return String(value)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#039;');
  }

  function safeUrl(value, image = false) {
    try {
      const url = new URL(value);
      if (image ? url.protocol !== 'https:' : !['https:', 'http:', 'mailto:'].includes(url.protocol)) return '';
      return url.href;
    } catch (_) { return ''; }
  }

  // Render a small Markdown subset using DOM nodes, never untrusted HTML.
  function appendInline(parent, text, markdown = true) {
    const pattern = /(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s<>]+|www\.[^\s<>]+|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi;
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      parent.append(document.createTextNode(text.slice(last, match.index)));
      const token = match[0];
      if (markdown && token.startsWith('**')) {
        const strong = document.createElement('strong');
        strong.textContent = token.slice(2, -2); parent.append(strong);
      } else {
        const md = markdown && token.match(/^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/);
        const label = md ? md[1] : token.replace(/[.,;:!?]+$/, '');
        const target = md ? md[2] : label.startsWith('www.') ? 'https://' + label : label.includes('@') && !/^https?:/i.test(label) ? 'mailto:' + label : label;
        const href = safeUrl(target);
        if (href) {
          const link = document.createElement('a'); link.className = 'message-link';
          link.href = href; link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.textContent = label; parent.append(link);
          if (!md) parent.append(document.createTextNode(token.slice(label.length)));
        } else parent.append(document.createTextNode(token));
      }
      last = match.index + token.length;
    }
    parent.append(document.createTextNode(text.slice(last)));
  }

  function normalizeImages(list, legacy, alt) {
    const result = [], seen = new Set();
    const candidates = Array.isArray(list) ? [...list] : [];
    if (legacy) candidates.push({ url: legacy, alt });
    for (const item of candidates) {
      const url = safeUrl(typeof item === 'string' ? item : item?.url, true);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      result.push({ url, alt: item?.alt || '10Alytics support guide', step: item?.step || '' });
    }
    return result;
  }

  function renderHistory() {
    conversationList.innerHTML = '';
    const items = conversations.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    historyEmpty.classList.toggle('hidden', items.length > 0);

    items.forEach((conv) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'conversation-card';
      card.innerHTML = `
        <img class="avatar" src="./10alytics-logo.webp" alt="10Alytics" />
        <div class="summary">
          <strong>Started ${escapeHtml(conv.startedLabel || '')}</strong>
          <p>${escapeHtml(conv.preview || '10Alytics Support conversation')}</p>
          ${conv.status === 'resolved' || conv.status === 'escalated' || conv.status === 'escalation_required' ? `<span class="status-pill">${conv.status === 'resolved' ? 'Ended' : 'Support recommended'}</span>` : ''}
        </div>
        <time>${escapeHtml(conv.dateLabel || '')}</time>
      `;
      card.addEventListener('click', () => openConversation(conv.sessionId));
      conversationList.appendChild(card);
    });
  }

  function renderMessages() {
    messagesEl.innerHTML = '';
    messages.forEach((msg) => appendMessageNode(msg));
    updateQuickQuestions();
    scrollToBottom();
  }

  function updateQuickQuestions() {
    quickQuestions.querySelectorAll('button[data-question]').forEach(button => { button.disabled = sending; });
  }

  function appendMessageNode(msg) {
    const row = document.createElement('div');
    row.className = `message-row ${msg.role === 'user' ? 'user' : 'assistant'}`;

    if (msg.role !== 'user') {
      const avatar = document.createElement('img');
      avatar.className = 'message-avatar';
      avatar.src = './10alytics-logo.webp';
      avatar.alt = '10Alytics';
      row.appendChild(avatar);
    }

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    const content = document.createElement('div');
    content.className = 'message-content';
    appendInline(content, String(msg.text || ''), msg.role !== 'user');
    bubble.appendChild(content);

    for (const item of normalizeImages(msg.images, msg.image, msg.imageAlt)) {
      const figure = document.createElement('figure'); figure.className = 'support-figure';
      const link = document.createElement('a'); link.href = item.url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      const img = document.createElement('img'); img.className = 'message-image';
      img.src = item.url; img.alt = item.alt; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
      link.appendChild(img); figure.appendChild(link);
      link.addEventListener('click', event => {
        if (!viewer.showModal || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        $('viewerImage').src = item.url;
        $('viewerImage').alt = item.alt;
        $('viewerLink').href = item.url;
        viewer.showModal();
      });
      img.addEventListener('load', () => {
        if (messagesEl.scrollHeight - messagesEl.scrollTop - messagesEl.clientHeight < img.clientHeight + 90) scrollToBottom();
      });
      const caption = document.createElement('figcaption');
      caption.textContent = item.step || item.alt; figure.appendChild(caption);
      img.addEventListener('error', () => { img.hidden = true; link.textContent = 'Open support screenshot'; });
      bubble.appendChild(figure);
    }
    const source = safeUrl(msg.sourceUrl);
    if (source) {
      const link = document.createElement('a'); link.className = 'message-link source-link';
      link.href = source; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'View official support article';
      bubble.appendChild(link);
    }
    if (msg.retryText && msg === messages[messages.length - 1]) {
      const retry = document.createElement('button');
      retry.type = 'button'; retry.className = 'retry-btn'; retry.textContent = 'Retry message';
      retry.addEventListener('click', () => {
        if (sending || msg !== messages[messages.length - 1]) return;
        messages.pop();
        renderMessages(); saveState();
        submitText(msg.retryText, true);
      });
      bubble.appendChild(retry);
    }
    const time = document.createElement('span'); time.className = 'message-time'; time.textContent = msg.time || ''; bubble.appendChild(time);

    row.appendChild(bubble);
    messagesEl.appendChild(row);
  }

  function addMessage(role, text, image = '', imageAlt = '', images = [], sourceUrl = '', retryText = '') {
    const msg = { role, text, image, imageAlt, images, sourceUrl, retryText, time: formatTime(), createdAt: Date.now() };
    messages.push(msg);
    messagesEl.querySelectorAll('.retry-btn').forEach(btn => btn.remove());
    appendMessageNode(msg);
    updateQuickQuestions();
    updateConversationPreview(text, role);
    saveState();
    scrollToBottom();
  }

  function updateConversationPreview(text, role) {
    if (!sessionId) return;
    let conv = conversations.find((c) => c.sessionId === sessionId);
    if (!conv) {
      const now = new Date();
      conv = {
        sessionId,
        startedAt: Date.now(),
        startedLabel: `${formatDate(now)} at ${formatTime(now)}`,
        dateLabel: formatDate(now),
        preview: '',
        status: 'open',
        updatedAt: Date.now()
      };
      conversations.push(conv);
    }
    conv.preview = `${role === 'assistant' ? '10Alytics: ' : 'You: '}${String(text || '').slice(0, 96)}`;
    conv.updatedAt = Date.now();
    conv.status = status;
  }

  function openConversation(id) {
    if (sending) return;
    saveState();
    const conv = conversations.find(c => c.sessionId === id);
    if (!conv) return;
    sessionId = id;
    messages = Array.isArray(conv.messages) ? conv.messages : [];
    status = conv.status || 'open';
    quickQuestions.open = !messages.some(m => m.role === 'user');
    saveState();
    showChat();
    renderMessages();
  }

  function startNewConversation(focus = true) {
    if (sending) return;
    saveState();
    sessionId = newSessionId();
    messages = [];
    status = 'open';
    quickQuestions.open = true;
    quickQuestions.querySelectorAll('.faq-topic').forEach(topic => { topic.open = false; });
    saveState();
    showChat();
    renderMessages();
    addMessage('assistant', welcomeMessage);
    if (focus && !window.matchMedia('(max-width: 520px)').matches) setTimeout(() => input.focus(), 120);
  }

  function showHistory() {
    if (sending) return;
    chatScreen.classList.add('hidden');
    historyScreen.classList.remove('hidden');
    renderHistory();
  }

  function showChat() {
    historyScreen.classList.add('hidden');
    chatScreen.classList.remove('hidden');
    applyStatus();
  }

  function applyStatus() {
    const referred = ['escalated', 'escalation_required'].includes(status);
    escalationBanner.classList.toggle('hidden', !referred);
    input.disabled = sending;
    sendButton.disabled = sending;
    updateQuickQuestions();
    $('backButton').disabled = sending;
    $('menuNewConversation').disabled = sending;
    $('menuClearHistory').disabled = sending;
    input.placeholder = 'Ask your own question...';
  }

  function setSending(value) {
    sending = value;
    typingRow.classList.toggle('hidden', !value);
    applyStatus();
    if (!value && !window.matchMedia('(max-width: 520px)').matches) input.focus();
    scrollToBottom();
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    });
  }

  function autosize() {
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 96)}px`;
  }

  function normalizeResponse(data) {
    if (Array.isArray(data)) data = data[0];
    if (typeof data === 'string' && data.trim()) return { message: data, images: [], status: 'open' };
    if (!data || typeof data !== 'object') throw new Error('Invalid support response');
    const body = data.response && typeof data.response === 'object' ? data.response : data;
    const message = body.message ?? body.assistant_response ?? body.text ?? body.output ?? body.response;
    if (typeof message !== 'string' || !message.trim() || body.status === 'error') throw new Error('Invalid support response');
    return {
      message,
      images: normalizeImages(body.images, body.image ?? body.image_url ?? body.selected_image?.url, body.image_alt ?? body.selected_image?.alt),
      sourceUrl: body.source_url || '',
      status: body.status || 'open',
      sessionId: body.sessionId ?? data.sessionId ?? body.session_id ?? sessionId
    };
  }

  function publicPageUrl() {
    try { const url = new URL(window.parent !== window ? document.referrer : window.location.href); return url.origin + url.pathname; }
    catch (_) { return ''; }
  }

  async function sendToApi(text) {
    if (!apiUrl) {
      // Development/demo mode: keeps the widget fully usable before the n8n URL is inserted.
      await new Promise((r) => setTimeout(r, 700));
      return {
        message: 'The widget is ready. Add your n8n webhook URL to connect me to the live 10Alytics support workflow.',
        image: '',
        status: 'open'
      };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
    const response = await fetch(apiUrl, {
      signal: controller.signal,
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId,
        message: text,
        chatInput: text,
        channel: 'web_widget',
        pageUrl: publicPageUrl(),
        timestamp: new Date().toISOString()
      })
    });

    const bodyText = await response.text();
    let payload = bodyText;
    try { payload = bodyText ? JSON.parse(bodyText) : {}; } catch (_) {}

    if (!response.ok) {
      const detail = typeof payload === 'string' ? payload : payload?.message || payload?.error || `HTTP ${response.status}`;
      throw new Error(detail);
    }

    if (typeof payload === 'string') throw new Error('Expected JSON response');
    return normalizeResponse(payload);
    } finally { clearTimeout(timer); }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;
    const text = input.value.trim();
    if (!text) return;
    submitText(text);
  }

  async function submitText(text, retry = false) {
    if (sending || !text) return;
    if (!sessionId) sessionId = newSessionId();
    input.value = '';
    autosize();
    quickQuestions.open = false;
    if (!retry) addMessage('user', text);
    setSending(true);

    try {
      const result = await sendToApi(text);
      if (result.sessionId && result.sessionId !== sessionId) throw new Error('Unexpected session ID');
      status = result.status || 'open';
      addMessage('assistant', result.message, '', '', result.images || [], result.sourceUrl || '');
      updateCurrentConversationStatus();
    } catch (error) {
      addMessage('assistant', 'I couldn’t connect to support just now. You can retry your message or email help@10alytics.io.', '', '', [], '', text);
      console.error('[10Alytics Support Widget]', error);
    } finally {
      setSending(false);
      applyStatus();
      saveState();
    }
  }

  function updateCurrentConversationStatus() {
    const conv = conversations.find((c) => c.sessionId === sessionId);
    if (conv) {
      conv.status = status;
      conv.updatedAt = Date.now();
    }
  }

  function clearHistory() {
    if (sending) return;
    if (!window.confirm('Clear conversation history on this device?')) return;
    sessionId = '';
    messages = [];
    conversations = [];
    status = 'open';
    try {
      [STORAGE_SESSION, STORAGE_MESSAGES, STORAGE_CONVERSATIONS].forEach(key => localStorage.removeItem(key));
    } catch (_) {}
    setMenu(false);
    showHistory();
  }

  $('newConversationButton').addEventListener('click', startNewConversation);
  $('backButton').addEventListener('click', showHistory);
  composer.addEventListener('submit', handleSubmit);
  input.addEventListener('input', autosize);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      composer.requestSubmit();
    }
  });

  function setMenu(open) {
    menuPopover.classList.toggle('hidden', !open);
    $('menuButton').setAttribute('aria-expanded', String(open));
  }
  $('menuButton').addEventListener('click', () => setMenu(menuPopover.classList.contains('hidden')));
  quickQuestions.addEventListener('click', event => {
    const button = event.target.closest('button[data-question]');
    if (button && !sending) submitText(button.dataset.question);
  });
  quickQuestions.querySelectorAll('.faq-topic').forEach(topic => {
    topic.addEventListener('toggle', () => {
      if (topic.open) quickQuestions.querySelectorAll('.faq-topic').forEach(other => { if (other !== topic) other.open = false; });
    });
  });
  $('closeViewer').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => $('viewerImage').removeAttribute('src'));
  document.addEventListener('keydown', event => { if (event.key === 'Escape') setMenu(false); });
  $('menuNewConversation').addEventListener('click', () => {
    setMenu(false);
    startNewConversation();
  });
  $('menuClearHistory').addEventListener('click', clearHistory);
  document.addEventListener('click', (event) => {
    if (!menuPopover.contains(event.target) && !$('menuButton').contains(event.target)) {
      setMenu(false);
    }
  });

  // Parent page can open/start the widget through postMessage.
  window.addEventListener('message', (event) => {
    if (window.parent === window || event.source !== window.parent) return;
    if (event.data?.type === '10A_WIDGET_NEW_CONVERSATION') startNewConversation();
    if (event.data?.type === '10A_WIDGET_SHOW_HISTORY') showHistory();
  });

  document.documentElement.style.setProperty('--orange', ORANGE);
  renderHistory();
  if (sessionId && messages.length) {
    quickQuestions.open = !messages.some(m => m.role === 'user');
    showChat();
    renderMessages();
  } else {
    startNewConversation(false);
  }
})();
