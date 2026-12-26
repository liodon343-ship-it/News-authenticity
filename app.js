/* ==========================================================================
   Verity — News Authenticity Intelligence Dashboard Client
   ========================================================================== */

(() => {
  'use strict';

  const STORAGE_KEYS = {
    HISTORY: 'verity_history_v1',
    GROUNDING: 'verity_use_grounding'
  };

  const SAMPLE_STORIES = {
    credible: {
      source: 'International Science Press Release',
      text: `GENEVA — Researchers collaborating across 14 European and Asian observatories published a peer-reviewed study in Nature Astronomy detailing new atmospheric measurements of exoplanet K2-18b taken with the James Webb Space Telescope. The authors emphasized that while carbon-bearing molecules such as methane and carbon dioxide were confirmed with high statistical confidence, earlier preliminary hints of biological gases remain inconclusive and require additional transit observations scheduled over the next 18 months.`
    },
    hoax: {
      source: 'Viral Forwarded Message',
      text: `URGENT BREAKING!! SHARE BEFORE THEY DELETE THIS!! Scientists at a secret underground lab in Zurich just admitted that all Wi-Fi routers built after 2022 emit a hidden 9G frequency that drains 40% of human Vitamin D overnight!! Wrapping your router in kitchen aluminum foil mixed with lemon slices completely blocks the waves — major telecom companies are paying governments billions to hide this simple trick!! Forward to 10 family members TONIGHT!!`
    },
    misleading: {
      source: 'Social Media Health Thread',
      text: `A brand-new clinical study proves that drinking 6 cups of black coffee every morning completely cures Type 2 diabetes within 30 days and eliminates the need for any prescription medication. Doctors don't want you to know that researchers observed lower blood sugar markers in coffee drinkers during a survey of 200 adults.`
    }
  };

  const DEMO_REPORT = {
    authenticity_score: 24,
    verdict: 'Misleading / Unverified',
    headline: 'Exaggerated Medical Claim Distorts Observational Findings',
    summary:
      'This post takes a modest, real-world observational correlation between coffee consumption and metabolic markers and inflates it into an unsupported claim that coffee "completely cures" Type 2 diabetes within 30 days. Major clinical guidelines state there is no dietary cure that replaces prescribed diabetes care in 30 days.',
    metrics: {
      factual_verifiability: 22,
      source_citation_quality: 18,
      neutrality_low_sensationalism: 25,
      logical_consistency: 31
    },
    claims: [
      {
        claim: 'Drinking 6 cups of black coffee daily completely cures Type 2 diabetes in 30 days.',
        status: 'False',
        reasoning:
          'No peer-reviewed clinical trial supports coffee as a cure for Type 2 diabetes. Observational studies only suggest modest risk reduction over long periods, not disease reversal in 30 days.'
      },
      {
        claim: 'Coffee eliminates the need for any prescription diabetes medication.',
        status: 'Misleading',
        reasoning:
          'Stopping prescribed diabetes medication without medical supervision is dangerous and unsupported by endocrinology guidelines.'
      },
      {
        claim: 'A survey of 200 adults observed lower blood sugar markers among coffee drinkers.',
        status: 'Unverifiable',
        reasoning:
          'No study title, journal, publication year, or authors are cited, and a small observational survey cannot establish causation.'
      }
    ],
    red_flags: [
      'Conspiratorial framing ("Doctors don\'t want you to know") designed to provoke distrust.',
      'Conflates a small observational survey with a "clinical study" proving causation.',
      'Makes an absolute miracle-cure promise ("completely cures within 30 days").',
      'Missing primary citation: no journal name, authors, or link to the study.'
    ],
    positive_signals: [
      'Loosely references a real area of nutritional research (coffee and glucose metabolism), though severely distorted.'
    ],
    verification_steps: [
      'Search PubMed or Google Scholar for the exact study authors or journal before trusting health claims.',
      'Check guidance from the American Diabetes Association (ADA) or World Health Organization (WHO).',
      'Distinguish between observational correlation ("associated with lower risk") and randomized clinical trials.'
    ],
    _meta: {
      mode: 'text',
      grounded: false,
      sources: [],
      searchQueries: [],
      analyzedAt: new Date().toISOString(),
      inputPreview: SAMPLE_STORIES.misleading.text.slice(0, 140),
      isDemo: true
    }
  };

  // Application State
  const state = {
    activeTab: 'text',
    uploadedImage: null, // { mimeType, base64, dataUrl, name }
    localServerAvailable: false,
    engineReady: false,
    currentReport: null,
    history: [],
    searchFilter: '',
    isLoading: false
  };

  // DOM References
  const el = {
    sidebar: document.getElementById('sidebar'),
    sidebarBackdrop: document.getElementById('sidebarBackdrop'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    closeSidebarBtn: document.getElementById('closeSidebarBtn'),
    sidebarSearch: document.getElementById('sidebarSearch'),
    navLinks: document.querySelectorAll('.nav-link'),
    historyCount: document.getElementById('historyCount'),
    engineStatusDot: document.getElementById('engineStatusDot'),
    engineStatusLabel: document.getElementById('engineStatusLabel'),
    serverStatusDisplay: document.getElementById('serverStatusDisplay'),
    sidebarDemoBtn: document.getElementById('sidebarDemoBtn'),

    topExportBtn: document.getElementById('topExportBtn'),
    newCheckBtn: document.getElementById('newCheckBtn'),

    kpiTotalChecks: document.getElementById('kpiTotalChecks'),
    kpiTotalBadge: document.getElementById('kpiTotalBadge'),
    kpiAvgScore: document.getElementById('kpiAvgScore'),
    kpiAvgBadge: document.getElementById('kpiAvgBadge'),
    kpiFlaggedCount: document.getElementById('kpiFlaggedCount'),
    kpiFlaggedBadge: document.getElementById('kpiFlaggedBadge'),
    kpiEngineState: document.getElementById('kpiEngineState'),
    kpiEngineBadge: document.getElementById('kpiEngineBadge'),

    workspaceSection: document.getElementById('workspaceSection'),
    recentReportsSection: document.getElementById('recentReportsSection'),

    tabBtns: document.querySelectorAll('.tab-btn'),
    panelText: document.getElementById('panel-text'),
    panelUrl: document.getElementById('panel-url'),
    panelImage: document.getElementById('panel-image'),

    verifyForm: document.getElementById('verifyForm'),
    newsText: document.getElementById('newsText'),
    charCount: document.getElementById('charCount'),
    sourceName: document.getElementById('sourceName'),
    newsUrl: document.getElementById('newsUrl'),
    fetchUrlBtn: document.getElementById('fetchUrlBtn'),
    urlFetchHint: document.getElementById('urlFetchHint'),
    fetchedPreviewWrap: document.getElementById('fetchedPreviewWrap'),
    fetchedText: document.getElementById('fetchedText'),
    clearFetchedBtn: document.getElementById('clearFetchedBtn'),

    imageDropzone: document.getElementById('imageDropzone'),
    imageInput: document.getElementById('imageInput'),
    dropzoneEmpty: document.getElementById('dropzoneEmpty'),
    dropzonePreview: document.getElementById('dropzonePreview'),
    previewImg: document.getElementById('previewImg'),
    removeImageBtn: document.getElementById('removeImageBtn'),
    imageContext: document.getElementById('imageContext'),

    useSearchGrounding: document.getElementById('useSearchGrounding'),
    formAlert: document.getElementById('formAlert'),
    verifyBtn: document.getElementById('verifyBtn'),
    demoReportBtn: document.getElementById('demoReportBtn'),
    emptyDemoBtn: document.getElementById('emptyDemoBtn'),

    reportCard: document.getElementById('reportCard'),
    reportEmpty: document.getElementById('reportEmpty'),
    reportLoading: document.getElementById('reportLoading'),
    reportContent: document.getElementById('reportContent'),
    loadingSteps: document.getElementById('loadingSteps'),

    verdictHeader: document.getElementById('verdictHeader'),
    gaugeFill: document.getElementById('gaugeFill'),
    scoreNumber: document.getElementById('scoreNumber'),
    verdictPill: document.getElementById('verdictPill'),
    groundingBadge: document.getElementById('groundingBadge'),
    verdictHeadline: document.getElementById('verdictHeadline'),
    verdictSummary: document.getElementById('verdictSummary'),
    verdictMeta: document.getElementById('verdictMeta'),
    reportNotice: document.getElementById('reportNotice'),

    copyReportBtn: document.getElementById('copyReportBtn'),
    downloadJsonBtn: document.getElementById('downloadJsonBtn'),
    metricsGrid: document.getElementById('metricsGrid'),
    claimsList: document.getElementById('claimsList'),
    redFlagsList: document.getElementById('redFlagsList'),
    positiveSignalsList: document.getElementById('positiveSignalsList'),
    sourcesSection: document.getElementById('sourcesSection'),
    searchQueriesWrap: document.getElementById('searchQueriesWrap'),
    sourcesList: document.getElementById('sourcesList'),
    verifyStepsList: document.getElementById('verifyStepsList'),

    tableSearchInput: document.getElementById('tableSearchInput'),
    historyTableBody: document.getElementById('historyTableBody'),
    clearHistoryBtn: document.getElementById('clearHistoryBtn')
  };

  /* ------------------------------------------------------------------------
     Initialization
     ------------------------------------------------------------------------ */
  function init() {
    loadSavedState();
    updateEngineStatusUI();
    updateDashboardMetrics();
    renderHistoryTable();
    bindEvents();
    checkServerHealth();
  }

  function loadSavedState() {
    const savedGrounding = localStorage.getItem(STORAGE_KEYS.GROUNDING);
    if (savedGrounding !== null) {
      el.useSearchGrounding.checked = savedGrounding === 'true';
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEYS.HISTORY);
      const parsed = raw ? JSON.parse(raw) : [];
      state.history = Array.isArray(parsed)
        ? parsed.map((item) => {
            // Strip any legacy model field from older saved history items
            if (item && item._meta && 'model' in item._meta) {
              const cleanMeta = { ...item._meta };
              delete cleanMeta.model;
              return { ...item, _meta: cleanMeta };
            }
            return item;
          })
        : [];
    } catch {
      state.history = [];
    }
  }

  function updateEngineStatusUI() {
    el.engineStatusDot.classList.remove('connected', 'offline');
    if (state.engineReady) {
      el.engineStatusDot.classList.add('connected');
      el.engineStatusLabel.textContent = 'Online';
      el.kpiEngineState.textContent = 'Active';
      el.kpiEngineBadge.className = 'trend-pill positive';
      el.kpiEngineBadge.textContent = el.useSearchGrounding.checked ? 'Web Cross-Check' : 'Forensic Mode';
    } else if (state.localServerAvailable) {
      el.engineStatusDot.classList.add('offline');
      el.engineStatusLabel.textContent = 'Not Configured';
      el.kpiEngineState.textContent = 'Standby';
      el.kpiEngineBadge.className = 'trend-pill warning';
      el.kpiEngineBadge.textContent = 'Check server .env';
    } else {
      el.engineStatusDot.classList.add('offline');
      el.engineStatusLabel.textContent = 'Server Offline';
      el.kpiEngineState.textContent = 'Offline';
      el.kpiEngineBadge.className = 'trend-pill negative';
      el.kpiEngineBadge.textContent = 'Run server.py';
    }
  }

  async function checkServerHealth() {
    if (window.location.protocol === 'file:') {
      state.localServerAvailable = false;
      state.engineReady = false;
      el.serverStatusDisplay.textContent = 'Offline (file://)';
      updateEngineStatusUI();
      return;
    }

    try {
      const resp = await fetch('/api/health', { cache: 'no-store' });
      if (resp.ok) {
        const data = await resp.json();
        if (data && data.status === 'ok') {
          state.localServerAvailable = true;
          state.engineReady = Boolean(data.engineReady);
          el.serverStatusDisplay.textContent = 'Ready';
          el.urlFetchHint.textContent =
            'URL extractor active — click "Fetch Text" to pull readable article content automatically.';
          updateEngineStatusUI();
          return;
        }
      }
    } catch {
      // Server unavailable
    }

    state.localServerAvailable = false;
    state.engineReady = false;
    el.serverStatusDisplay.textContent = 'Unavailable';
    updateEngineStatusUI();
  }

  /* ------------------------------------------------------------------------
     Event Bindings
     ------------------------------------------------------------------------ */
  function bindEvents() {
    // Mobile sidebar drawer
    el.mobileMenuBtn?.addEventListener('click', openMobileSidebar);
    el.closeSidebarBtn?.addEventListener('click', closeMobileSidebar);
    el.sidebarBackdrop?.addEventListener('click', closeMobileSidebar);

    // Sidebar navigation
    el.navLinks.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.nav;
        setActiveNav(target);
        closeMobileSidebar();

        if (target === 'text' || target === 'url' || target === 'image') {
          switchTab(target);
          el.workspaceSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else if (target === 'history') {
          el.recentReportsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });

    // Topbar actions
    el.newCheckBtn?.addEventListener('click', () => {
      setActiveNav('dashboard');
      el.workspaceSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (state.activeTab === 'text') el.newsText.focus();
      else if (state.activeTab === 'url') el.newsUrl.focus();
    });
    el.topExportBtn?.addEventListener('click', handleDownloadJson);

    // Synced search filters (sidebar + table)
    const onSearchInput = (value) => {
      state.searchFilter = value.trim().toLowerCase();
      if (el.sidebarSearch && el.sidebarSearch.value !== value) el.sidebarSearch.value = value;
      if (el.tableSearchInput && el.tableSearchInput.value !== value) el.tableSearchInput.value = value;
      renderHistoryTable();
    };
    el.sidebarSearch?.addEventListener('input', (e) => {
      onSearchInput(e.target.value);
      if (e.target.value.trim()) {
        el.recentReportsSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
    el.tableSearchInput?.addEventListener('input', (e) => onSearchInput(e.target.value));

    // Tabs
    el.tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.dataset.tab);
      });
    });

    // Character counter
    el.newsText.addEventListener('input', () => {
      el.charCount.textContent = `${el.newsText.value.length.toLocaleString()} chars`;
    });

    // Sample buttons
    document.querySelectorAll('[data-sample]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sample = SAMPLE_STORIES[btn.dataset.sample];
        if (!sample) return;
        switchTab('text');
        el.newsText.value = sample.text;
        el.sourceName.value = sample.source;
        el.charCount.textContent = `${sample.text.length.toLocaleString()} chars`;
        hideAlert(el.formAlert);
      });
    });

    // Search grounding toggle persistence
    el.useSearchGrounding.addEventListener('change', () => {
      localStorage.setItem(STORAGE_KEYS.GROUNDING, String(el.useSearchGrounding.checked));
      updateEngineStatusUI();
    });

    // URL fetch button
    el.fetchUrlBtn.addEventListener('click', handleFetchUrl);
    el.clearFetchedBtn.addEventListener('click', () => {
      el.fetchedText.value = '';
      el.fetchedPreviewWrap.hidden = true;
    });

    // Image upload, drag-drop, clipboard paste
    el.imageDropzone.addEventListener('click', (e) => {
      if (e.target === el.removeImageBtn) return;
      el.imageInput.click();
    });
    el.imageDropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.imageInput.click();
      }
    });
    el.imageInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) processImageFile(file);
    });
    el.imageDropzone.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.imageDropzone.classList.add('dragover');
    });
    el.imageDropzone.addEventListener('dragleave', () => {
      el.imageDropzone.classList.remove('dragover');
    });
    el.imageDropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      el.imageDropzone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) processImageFile(file);
    });
    el.removeImageBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      clearUploadedImage();
    });
    document.addEventListener('paste', (e) => {
      if (state.activeTab !== 'image') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            processImageFile(file);
            break;
          }
        }
      }
    });

    // Form submit & Demo report buttons
    el.verifyForm.addEventListener('submit', handleVerifySubmit);
    const showDemo = () => {
      hideAlert(el.formAlert);
      renderReport(DEMO_REPORT);
      closeMobileSidebar();
      if (window.innerWidth <= 1220) {
        el.reportCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    el.demoReportBtn.addEventListener('click', showDemo);
    el.emptyDemoBtn?.addEventListener('click', showDemo);
    el.sidebarDemoBtn?.addEventListener('click', showDemo);

    // Export buttons
    el.copyReportBtn.addEventListener('click', handleCopySummary);
    el.downloadJsonBtn.addEventListener('click', handleDownloadJson);

    // Clear history
    el.clearHistoryBtn.addEventListener('click', () => {
      state.history = [];
      localStorage.removeItem(STORAGE_KEYS.HISTORY);
      updateDashboardMetrics();
      renderHistoryTable();
    });

    // Escape closes mobile drawer
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMobileSidebar();
    });
  }

  function openMobileSidebar() {
    el.sidebar.classList.add('open');
    el.sidebarBackdrop.hidden = false;
  }

  function closeMobileSidebar() {
    el.sidebar.classList.remove('open');
    el.sidebarBackdrop.hidden = true;
  }

  function setActiveNav(navId) {
    el.navLinks.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.nav === navId);
    });
  }

  function switchTab(tab) {
    state.activeTab = tab;
    el.tabBtns.forEach((btn) => {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    el.panelText.hidden = tab !== 'text';
    el.panelUrl.hidden = tab !== 'url';
    el.panelImage.hidden = tab !== 'image';
    hideAlert(el.formAlert);
  }

  /* ------------------------------------------------------------------------
     URL Fetcher & Image Processing
     ------------------------------------------------------------------------ */
  async function handleFetchUrl() {
    const url = el.newsUrl.value.trim();
    hideAlert(el.formAlert);

    if (!url || !/^https?:\/\/.+/i.test(url)) {
      showAlert(el.formAlert, 'Please enter a valid http:// or https:// news article URL.');
      return;
    }

    if (!state.localServerAvailable) {
      showAlert(
        el.formAlert,
        'Auto-fetching external URLs requires running the local server (python server.py) and opening http://127.0.0.1:8000.',
        'info'
      );
      return;
    }

    el.fetchUrlBtn.disabled = true;
    el.fetchUrlBtn.textContent = 'Fetching...';

    try {
      const resp = await fetch(`/api/fetch-url?url=${encodeURIComponent(url)}`);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.error || `Could not fetch URL (HTTP ${resp.status}).`);
      }

      const combined = [
        data.title ? `Headline: ${data.title}` : '',
        data.description ? `Summary: ${data.description}` : '',
        data.content || ''
      ]
        .filter(Boolean)
        .join('\n\n');

      el.fetchedText.value = combined;
      el.fetchedPreviewWrap.hidden = false;
    } catch (err) {
      showAlert(el.formAlert, `URL extraction failed: ${err.message}`);
    } finally {
      el.fetchUrlBtn.disabled = false;
      el.fetchUrlBtn.textContent = 'Fetch Text';
    }
  }

  function processImageFile(file) {
    hideAlert(el.formAlert);
    if (!file.type.startsWith('image/')) {
      showAlert(el.formAlert, 'Please upload a PNG, JPG, or WebP image file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, 0.88);
        const base64 = dataUrl.split(',')[1];

        state.uploadedImage = {
          mimeType,
          base64,
          dataUrl,
          name: file.name || 'pasted-screenshot.png'
        };

        el.previewImg.src = dataUrl;
        el.dropzoneEmpty.hidden = true;
        el.dropzonePreview.hidden = false;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function clearUploadedImage() {
    state.uploadedImage = null;
    el.imageInput.value = '';
    el.previewImg.removeAttribute('src');
    el.dropzonePreview.hidden = true;
    el.dropzoneEmpty.hidden = false;
  }

  /* ------------------------------------------------------------------------
     Fact-Checking Analysis Engine (Backend Proxy — Model Hidden)
     ------------------------------------------------------------------------ */
  async function handleVerifySubmit(e) {
    e.preventDefault();
    if (state.isLoading) return;
    hideAlert(el.formAlert);

    if (!state.localServerAvailable) {
      showAlert(
        el.formAlert,
        'Verification server is offline. Start it with "python server.py" and open http://127.0.0.1:8000.'
      );
      return;
    }

    if (!state.engineReady) {
      showAlert(
        el.formAlert,
        'Verification engine is not configured on the server. Add your API key to the project .env file and restart server.py.'
      );
      return;
    }

    const inputPayload = collectInputPayload();
    if (!inputPayload.ok) {
      showAlert(el.formAlert, inputPayload.error);
      return;
    }

    setLoadingState(true);
    const stopStepAnim = startLoadingStepAnimation();

    try {
      const report = await runFactCheck(inputPayload);
      stopStepAnim();
      setLoadingState(false);
      renderReport(report);
      saveToHistory(report);
      if (window.innerWidth <= 1220) {
        el.reportCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (err) {
      stopStepAnim();
      setLoadingState(false);
      el.reportEmpty.hidden = Boolean(state.currentReport);
      el.reportContent.hidden = !state.currentReport;
      showAlert(el.formAlert, err.message);
    }
  }

  function collectInputPayload() {
    if (state.activeTab === 'text') {
      const text = el.newsText.value.trim();
      const source = el.sourceName.value.trim();
      if (text.length < 15) {
        return { ok: false, error: 'Please paste at least a short headline or claim (15+ characters).' };
      }
      return {
        ok: true,
        mode: 'text',
        text,
        source,
        preview: text.slice(0, 140)
      };
    }

    if (state.activeTab === 'url') {
      const url = el.newsUrl.value.trim();
      const extracted = el.fetchedText.value.trim();
      if (!url && !extracted) {
        return { ok: false, error: 'Please enter a news article URL or fetch its text first.' };
      }
      if (url && !/^https?:\/\/.+/i.test(url)) {
        return { ok: false, error: 'Please enter a valid http:// or https:// URL.' };
      }
      return {
        ok: true,
        mode: 'url',
        url,
        text: extracted,
        preview: url || extracted.slice(0, 140)
      };
    }

    if (state.activeTab === 'image') {
      if (!state.uploadedImage) {
        return { ok: false, error: 'Please upload, drop, or paste a screenshot of the news item.' };
      }
      const extraContext = el.imageContext.value.trim();
      return {
        ok: true,
        mode: 'image',
        image: state.uploadedImage,
        text: extraContext,
        preview: extraContext ? `[Screenshot] ${extraContext.slice(0, 110)}` : `[Screenshot] ${state.uploadedImage.name}`
      };
    }

    return { ok: false, error: 'Unsupported input mode.' };
  }

  function buildPrompt(payload) {
    const today = new Date().toISOString().slice(0, 10);
    const schemaSpec = `{
  "authenticity_score": <integer 0-100>,
  "verdict": <one of: "Likely Authentic", "Mostly Credible", "Mixed / Needs Context", "Misleading / Unverified", "Likely Fabricated / False">,
  "headline": <short 5-12 word editorial summary headline>,
  "summary": <2-3 clear, neutral sentences explaining the verdict>,
  "metrics": {
    "factual_verifiability": <integer 0-100>,
    "source_citation_quality": <integer 0-100>,
    "neutrality_low_sensationalism": <integer 0-100>,
    "logical_consistency": <integer 0-100>
  },
  "claims": [
    {
      "claim": <specific atomic factual claim extracted from the news>,
      "status": <one of: "Supported", "Disputed", "Misleading", "Unverifiable", "False">,
      "reasoning": <concise 1-2 sentence evidence-based explanation>
    }
  ],
  "red_flags": [<list of concrete manipulation, clickbait, bias, or factual red flags; empty array if none>],
  "positive_signals": [<list of concrete credibility indicators such as named primary sources, verifiable dates, balanced framing>],
  "verification_steps": [<3 actionable steps a reader can take to independently verify this story>]
}`;

    let userContent = '';
    if (payload.mode === 'text') {
      userContent = `Reported Source: ${payload.source || 'Not specified'}\n\nNews Content to Verify:\n"""\n${payload.text}\n"""`;
    } else if (payload.mode === 'url') {
      userContent = `Article URL: ${payload.url || 'Not provided'}\n`;
      if (payload.text) {
        userContent += `\nExtracted Article Text:\n"""\n${payload.text.slice(0, 14000)}\n"""`;
      } else {
        userContent += `\nNo extracted body text was supplied. Investigate the story referenced by this URL using live search if available; if you cannot access the article contents, state clearly what is unverifiable and avoid guessing.`;
      }
    } else if (payload.mode === 'image') {
      userContent = `Inspect the attached screenshot of a news headline, article, or social media post. Transcribe and verify the core factual claims visible in the image, and note visual or editorial authenticity clues (missing outlet attribution, clickbait formatting, manipulated wording, etc.).\nExtra user context: ${payload.text || 'None provided'}`;
    }

    return `You are Verity, a rigorous, non-partisan investigative journalist and fact-checking analyst.
Today's date is ${today}.

Evaluate the authenticity and credibility of the submitted news item carefully and objectively.
- Separate verifiable facts from opinion, satire, exaggeration, and fabricated claims.
- Do not invent facts or pretend to have verified breaking news if you lack reliable evidence; mark uncertain claims as "Unverifiable".
- Score conservatively: 80-100 = Likely Authentic, 60-79 = Mostly Credible, 40-59 = Mixed / Needs Context, 20-39 = Misleading / Unverified, 0-19 = Likely Fabricated / False.

Return ONLY a single valid JSON object matching this exact schema (no extra commentary before or after the JSON):
${schemaSpec}

---
${userContent}`;
  }

  async function executeAnalysisRequest({ promptText, image, useGrounding }) {
    const parts = [{ text: promptText }];
    if (image) {
      parts.push({
        inline_data: {
          mime_type: image.mimeType,
          data: image.base64
        }
      });
    }

    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.2
      }
    };

    if (useGrounding) {
      body.tools = [{ google_search: {} }];
    } else {
      body.generationConfig.responseMimeType = 'application/json';
    }

    const resp = await fetch('/api/analyze', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ payload: body })
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const apiMsg = data?.error?.message || `Verification request failed (HTTP ${resp.status}).`;
      const error = new Error(apiMsg);
      error.status = resp.status;
      throw error;
    }

    return data;
  }

  async function runFactCheck(payload) {
    const promptText = buildPrompt(payload);
    const wantsGrounding = el.useSearchGrounding.checked;

    let rawResponse = null;
    let groundedUsed = false;
    let fallbackNotice = '';

    if (wantsGrounding) {
      try {
        rawResponse = await executeAnalysisRequest({
          promptText,
          image: payload.image || null,
          useGrounding: true
        });
        groundedUsed = true;
      } catch (err) {
        if (err.status === 400 || err.status === 403 || err.status === 429) {
          fallbackNotice =
            'Live web search grounding was temporarily unavailable, so Verity completed this check using forensic text and claim analysis.';
          try {
            rawResponse = await executeAnalysisRequest({
              promptText,
              image: payload.image || null,
              useGrounding: false
            });
            groundedUsed = false;
          } catch (fallbackErr) {
            throw formatFriendlyEngineError(fallbackErr);
          }
        } else {
          throw formatFriendlyEngineError(err);
        }
      }
    } else {
      try {
        rawResponse = await executeAnalysisRequest({
          promptText,
          image: payload.image || null,
          useGrounding: false
        });
      } catch (err) {
        throw formatFriendlyEngineError(err);
      }
    }

    const candidate = rawResponse?.candidates?.[0];
    if (!candidate) {
      const blockReason = rawResponse?.promptFeedback?.blockReason;
      throw new Error(
        blockReason
          ? `The verification engine declined to process this input (Content policy: ${blockReason}).`
          : 'The verification engine returned an empty response. Please try again.'
      );
    }

    const textParts = (candidate.content?.parts || [])
      .map((p) => (typeof p.text === 'string' ? p.text : ''))
      .join('\n')
      .trim();

    const parsed = parseStructuredJson(textParts);
    const groundingMeta = extractGroundingMetadata(candidate.groundingMetadata);

    return normalizeReport(parsed, {
      mode: payload.mode,
      grounded: groundedUsed && (groundingMeta.sources.length > 0 || groundingMeta.searchQueries.length > 0),
      fallbackNotice,
      sources: groundingMeta.sources,
      searchQueries: groundingMeta.searchQueries,
      analyzedAt: new Date().toISOString(),
      inputPreview: payload.preview
    });
  }

  function formatFriendlyEngineError(err) {
    const status = err?.status;
    if (status === 401 || status === 403) {
      return new Error('Verification engine authentication failed. Please check your server configuration.');
    }
    if (status === 429) {
      return new Error('Verification engine is currently rate-limited. Please wait a moment and try again.');
    }
    return new Error(err?.message || 'Unable to complete verification right now. Please try again.');
  }

  function parseStructuredJson(rawText) {
    if (!rawText) {
      throw new Error('The verification engine did not return analyzable content.');
    }

    try {
      return JSON.parse(rawText);
    } catch {
      // continue
    }

    const fenceMatch = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
      try {
        return JSON.parse(fenceMatch[1].trim());
      } catch {
        // continue
      }
    }

    const firstBrace = rawText.indexOf('{');
    const lastBrace = rawText.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        return JSON.parse(rawText.slice(firstBrace, lastBrace + 1));
      } catch {
        // continue
      }
    }

    throw new Error('Received an unexpected analysis format. Please try running the check again.');
  }

  function extractGroundingMetadata(meta) {
    const sources = [];
    const seenUrls = new Set();
    const searchQueries = Array.isArray(meta?.webSearchQueries)
      ? meta.webSearchQueries.filter((q) => typeof q === 'string' && q.trim())
      : [];

    const chunks = Array.isArray(meta?.groundingChunks) ? meta.groundingChunks : [];
    chunks.forEach((chunk) => {
      const uri = chunk?.web?.uri;
      const title = chunk?.web?.title || uri;
      if (uri && safeUrl(uri) && !seenUrls.has(uri)) {
        seenUrls.add(uri);
        sources.push({ uri, title });
      }
    });

    return { sources, searchQueries };
  }

  function normalizeReport(raw, meta) {
    const clamp = (n, fallback = 50) => {
      const num = Number(n);
      if (Number.isNaN(num)) return fallback;
      return Math.max(0, Math.min(100, Math.round(num)));
    };

    const score = clamp(raw.authenticity_score, 50);
    const defaultVerdict = scoreToVerdict(score);

    return {
      authenticity_score: score,
      verdict: typeof raw.verdict === 'string' && raw.verdict.trim() ? raw.verdict.trim() : defaultVerdict,
      headline: typeof raw.headline === 'string' && raw.headline.trim() ? raw.headline.trim() : 'Authenticity Assessment',
      summary: typeof raw.summary === 'string' && raw.summary.trim() ? raw.summary.trim() : 'No summary provided.',
      metrics: {
        factual_verifiability: clamp(raw?.metrics?.factual_verifiability, score),
        source_citation_quality: clamp(raw?.metrics?.source_citation_quality, score),
        neutrality_low_sensationalism: clamp(raw?.metrics?.neutrality_low_sensationalism, score),
        logical_consistency: clamp(raw?.metrics?.logical_consistency, score)
      },
      claims: Array.isArray(raw.claims)
        ? raw.claims
            .filter((c) => c && typeof c.claim === 'string')
            .map((c) => ({
              claim: c.claim.trim(),
              status: typeof c.status === 'string' ? c.status.trim() : 'Unverifiable',
              reasoning: typeof c.reasoning === 'string' ? c.reasoning.trim() : ''
            }))
        : [],
      red_flags: Array.isArray(raw.red_flags) ? raw.red_flags.filter((x) => typeof x === 'string' && x.trim()) : [],
      positive_signals: Array.isArray(raw.positive_signals)
        ? raw.positive_signals.filter((x) => typeof x === 'string' && x.trim())
        : [],
      verification_steps: Array.isArray(raw.verification_steps)
        ? raw.verification_steps.filter((x) => typeof x === 'string' && x.trim())
        : [],
      _meta: meta
    };
  }

  function scoreToVerdict(score) {
    if (score >= 80) return 'Likely Authentic';
    if (score >= 60) return 'Mostly Credible';
    if (score >= 40) return 'Mixed / Needs Context';
    if (score >= 20) return 'Misleading / Unverified';
    return 'Likely Fabricated / False';
  }

  function scoreToThemeClass(score) {
    if (score >= 80) return 'verdict-authentic';
    if (score >= 60) return 'verdict-credible';
    if (score >= 40) return 'verdict-mixed';
    if (score >= 20) return 'verdict-misleading';
    return 'verdict-false';
  }

  function scoreToColorVar(score) {
    if (score >= 80) return 'var(--authentic)';
    if (score >= 60) return 'var(--credible)';
    if (score >= 40) return 'var(--mixed)';
    if (score >= 20) return 'var(--misleading)';
    return 'var(--false)';
  }

  /* ------------------------------------------------------------------------
     Report Rendering & KPI Dashboard Updates
     ------------------------------------------------------------------------ */
  function setLoadingState(loading) {
    state.isLoading = loading;
    el.verifyBtn.disabled = loading;
    el.demoReportBtn.disabled = loading;
    if (loading) {
      el.reportEmpty.hidden = true;
      el.reportContent.hidden = true;
      el.reportLoading.hidden = false;
    } else {
      el.reportLoading.hidden = true;
    }
  }

  function startLoadingStepAnimation() {
    const items = Array.from(el.loadingSteps.querySelectorAll('li'));
    items.forEach((li, idx) => {
      li.classList.remove('active', 'done');
      if (idx === 0) li.classList.add('active');
    });

    let current = 0;
    const timer = setInterval(() => {
      if (current < items.length - 1) {
        items[current].classList.remove('active');
        items[current].classList.add('done');
        current += 1;
        items[current].classList.add('active');
      }
    }, 1700);

    return () => clearInterval(timer);
  }

  function renderReport(report) {
    state.currentReport = report;
    el.topExportBtn.disabled = false;
    el.reportEmpty.hidden = true;
    el.reportLoading.hidden = true;
    el.reportContent.hidden = false;

    const score = report.authenticity_score;
    const themeClass = scoreToThemeClass(score);

    el.verdictHeader.className = `verdict-header ${themeClass}`;
    el.verdictPill.textContent = report.verdict;
    el.verdictHeadline.textContent = report.headline;
    el.verdictSummary.textContent = report.summary;

    const meta = report._meta || {};
    if (meta.isDemo) {
      el.groundingBadge.textContent = 'Interactive Demo Preview';
    } else if (meta.grounded) {
      el.groundingBadge.textContent = 'Live Web Verified';
    } else {
      el.groundingBadge.textContent = 'Forensic Analysis';
    }

    const timestamp = meta.analyzedAt ? new Date(meta.analyzedAt).toLocaleString() : '';
    const modeLabel = meta.mode ? `${meta.mode.toUpperCase()} INPUT` : 'VERIFICATION REPORT';
    el.verdictMeta.textContent = timestamp ? `${modeLabel} • Checked ${timestamp}` : modeLabel;

    if (meta.fallbackNotice) {
      el.reportNotice.textContent = meta.fallbackNotice;
      el.reportNotice.hidden = false;
    } else {
      el.reportNotice.hidden = true;
    }

    animateGauge(score);

    const metricLabels = [
      { key: 'factual_verifiability', label: 'Factual Verifiability' },
      { key: 'source_citation_quality', label: 'Source & Citation Quality' },
      { key: 'neutrality_low_sensationalism', label: 'Neutrality (Low Sensationalism)' },
      { key: 'logical_consistency', label: 'Logical Consistency' }
    ];

    el.metricsGrid.innerHTML = '';
    metricLabels.forEach(({ key, label }) => {
      const val = report.metrics?.[key] ?? score;
      const item = document.createElement('div');
      item.className = 'metric-item';

      const top = document.createElement('div');
      top.className = 'metric-top';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = label;
      const valSpan = document.createElement('span');
      valSpan.textContent = `${val}/100`;
      top.append(nameSpan, valSpan);

      const bar = document.createElement('div');
      bar.className = 'metric-bar';
      const fill = document.createElement('div');
      fill.className = 'metric-bar-fill';
      fill.style.width = `${val}%`;
      fill.style.backgroundColor = scoreToColorVar(val);
      bar.appendChild(fill);

      item.append(top, bar);
      el.metricsGrid.appendChild(item);
    });

    // Claims list
    el.claimsList.innerHTML = '';
    if (report.claims.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'No distinct factual claims were extracted from this input.';
      el.claimsList.appendChild(empty);
    } else {
      report.claims.forEach((c) => {
        const card = document.createElement('div');
        card.className = 'claim-card';

        const top = document.createElement('div');
        top.className = 'claim-top';

        const claimText = document.createElement('div');
        claimText.className = 'claim-text';
        claimText.textContent = c.claim;

        const statusBadge = document.createElement('span');
        const statusKey = (c.status || 'unverifiable').toLowerCase().replace(/[^a-z]/g, '');
        statusBadge.className = `claim-status ${statusKey}`;
        statusBadge.textContent = c.status;

        top.append(claimText, statusBadge);

        const reason = document.createElement('p');
        reason.className = 'claim-reason';
        reason.textContent = c.reasoning;

        card.append(top, reason);
        el.claimsList.appendChild(card);
      });
    }

    renderSignalList(el.redFlagsList, report.red_flags, 'No major manipulation red flags detected.');
    renderSignalList(el.positiveSignalsList, report.positive_signals, 'No strong corroborating credibility markers found.');

    const sources = Array.isArray(meta.sources) ? meta.sources : [];
    const queries = Array.isArray(meta.searchQueries) ? meta.searchQueries : [];

    if (sources.length > 0 || queries.length > 0) {
      el.sourcesSection.hidden = false;

      el.searchQueriesWrap.innerHTML = '';
      if (queries.length > 0) {
        el.searchQueriesWrap.hidden = false;
        queries.forEach((q) => {
          const pill = document.createElement('span');
          pill.className = 'query-pill';
          pill.textContent = `Search: "${q}"`;
          el.searchQueriesWrap.appendChild(pill);
        });
      } else {
        el.searchQueriesWrap.hidden = true;
      }

      el.sourcesList.innerHTML = '';
      sources.forEach((src) => {
        const href = safeUrl(src.uri);
        if (!href) return;
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';

        const titleSpan = document.createElement('span');
        titleSpan.className = 'source-title';
        titleSpan.textContent = src.title || href;

        const domainSpan = document.createElement('span');
        domainSpan.className = 'source-domain';
        try {
          domainSpan.textContent = new URL(href).hostname.replace(/^www\./, '');
        } catch {
          domainSpan.textContent = href;
        }

        a.append(titleSpan, domainSpan);
        li.appendChild(a);
        el.sourcesList.appendChild(li);
      });
    } else {
      el.sourcesSection.hidden = true;
    }

    el.verifyStepsList.innerHTML = '';
    const steps =
      report.verification_steps.length > 0
        ? report.verification_steps
        : ['Cross-check this story against at least two established wire services (e.g., Reuters, AP) or primary official records.'];
    steps.forEach((step) => {
      const li = document.createElement('li');
      li.textContent = step;
      el.verifyStepsList.appendChild(li);
    });
  }

  function renderSignalList(container, items, emptyText) {
    container.innerHTML = '';
    if (!items || items.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty-item';
      li.textContent = emptyText;
      container.appendChild(li);
      return;
    }
    items.forEach((text) => {
      const li = document.createElement('li');
      li.textContent = text;
      container.appendChild(li);
    });
  }

  function animateGauge(targetScore) {
    const circumference = 2 * Math.PI * 50;
    const targetOffset = circumference - (targetScore / 100) * circumference;

    el.gaugeFill.style.strokeDasharray = `${circumference}`;
    el.gaugeFill.style.strokeDashoffset = `${circumference}`;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        el.gaugeFill.style.strokeDashoffset = `${targetOffset}`;
      });
    });

    const duration = 700;
    const start = performance.now();
    function tick(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.scoreNumber.textContent = String(Math.round(eased * targetScore));
      if (progress < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------------
     KPI Metrics, History Table & Export
     ------------------------------------------------------------------------ */
  function saveToHistory(report) {
    if (report?._meta?.isDemo) return;
    state.history.unshift(report);
    if (state.history.length > 30) state.history = state.history.slice(0, 30);
    try {
      localStorage.setItem(STORAGE_KEYS.HISTORY, JSON.stringify(state.history));
    } catch {
      // Ignore storage quota errors gracefully
    }
    updateDashboardMetrics();
    renderHistoryTable();
  }

  function updateDashboardMetrics() {
    const total = state.history.length;
    el.historyCount.textContent = String(total);
    el.historyCount.hidden = total === 0;
    el.kpiTotalChecks.textContent = String(total);

    if (total === 0) {
      el.kpiTotalBadge.textContent = 'No checks yet';
      el.kpiAvgScore.textContent = '--';
      el.kpiAvgBadge.className = 'trend-pill neutral';
      el.kpiAvgBadge.textContent = 'Score / 100';
      el.kpiFlaggedCount.textContent = '0';
      el.kpiFlaggedBadge.className = 'trend-pill neutral';
      el.kpiFlaggedBadge.textContent = 'Score < 50';
      return;
    }

    const avg = Math.round(state.history.reduce((sum, r) => sum + (Number(r.authenticity_score) || 0), 0) / total);
    const flagged = state.history.filter((r) => (Number(r.authenticity_score) || 0) < 50).length;
    const flaggedPct = Math.round((flagged / total) * 100);

    el.kpiTotalBadge.textContent = `${total} saved`;
    el.kpiAvgScore.textContent = `${avg}%`;
    el.kpiAvgBadge.className = avg >= 60 ? 'trend-pill positive' : avg >= 40 ? 'trend-pill warning' : 'trend-pill negative';
    el.kpiAvgBadge.textContent = scoreToVerdict(avg);

    el.kpiFlaggedCount.textContent = String(flagged);
    el.kpiFlaggedBadge.className = flagged > 0 ? 'trend-pill negative' : 'trend-pill positive';
    el.kpiFlaggedBadge.textContent = `${flaggedPct}% of total`;
  }

  function renderHistoryTable() {
    el.historyTableBody.innerHTML = '';

    const query = state.searchFilter;
    const filtered = state.history.filter((item) => {
      if (!query) return true;
      const haystack = `${item.headline || ''} ${item.verdict || ''} ${item._meta?.inputPreview || ''}`.toLowerCase();
      return haystack.includes(query);
    });

    if (filtered.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'table-empty-cell';
      td.textContent =
        state.history.length === 0
          ? 'No saved verification reports yet. Run a check above to populate your dashboard table.'
          : 'No verification reports match your search filter.';
      tr.appendChild(td);
      el.historyTableBody.appendChild(tr);
      return;
    }

    filtered.forEach((item) => {
      const tr = document.createElement('tr');

      // Story / Assessment
      const tdTitle = document.createElement('td');
      const titleDiv = document.createElement('div');
      titleDiv.className = 'table-story-title';
      titleDiv.textContent = item.headline || 'Authenticity Assessment';
      const subDiv = document.createElement('div');
      subDiv.className = 'table-story-sub';
      subDiv.textContent = item._meta?.inputPreview || '';
      tdTitle.append(titleDiv, subDiv);

      // Source Type
      const tdType = document.createElement('td');
      const typeBadge = document.createElement('span');
      typeBadge.className = 'type-badge';
      const modeMap = { text: 'Text', url: 'URL', image: 'Screenshot' };
      typeBadge.textContent = modeMap[item._meta?.mode] || 'Text';
      tdType.appendChild(typeBadge);

      // Score
      const tdScore = document.createElement('td');
      const scoreSpan = document.createElement('span');
      scoreSpan.className = 'table-score';
      scoreSpan.style.color = scoreToColorVar(item.authenticity_score);
      scoreSpan.textContent = `${item.authenticity_score}/100`;
      tdScore.appendChild(scoreSpan);

      // Verdict Pill
      const tdVerdict = document.createElement('td');
      const verdictPill = document.createElement('span');
      verdictPill.className = `table-verdict-pill ${scoreToThemeClass(item.authenticity_score)}`;
      verdictPill.textContent = item.verdict;
      tdVerdict.appendChild(verdictPill);

      // Date
      const tdDate = document.createElement('td');
      tdDate.textContent = item._meta?.analyzedAt
        ? new Date(item._meta.analyzedAt).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          })
        : '--';

      // Action
      const tdAction = document.createElement('td');
      tdAction.className = 'col-action';
      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'btn btn-sm btn-surface';
      viewBtn.textContent = 'Open';
      tdAction.appendChild(viewBtn);

      const loadThisReport = () => {
        renderReport(item);
        el.reportCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };

      tr.addEventListener('click', loadThisReport);
      viewBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        loadThisReport();
      });

      tr.append(tdTitle, tdType, tdScore, tdVerdict, tdDate, tdAction);
      el.historyTableBody.appendChild(tr);
    });
  }

  async function handleCopySummary() {
    if (!state.currentReport) return;
    const r = state.currentReport;
    const lines = [
      `# Verity News Authenticity Report`,
      `**Score:** ${r.authenticity_score}/100 (${r.verdict})`,
      `**Headline:** ${r.headline}`,
      ``,
      `## Summary`,
      r.summary,
      ``,
      `## Claims Checked`,
      ...r.claims.map((c) => `- [${c.status}] ${c.claim} — ${c.reasoning}`),
      ``,
      `## Red Flags`,
      ...(r.red_flags.length ? r.red_flags.map((f) => `- ${f}`) : ['- None detected']),
      ``,
      `## Verification Steps`,
      ...r.verification_steps.map((s, i) => `${i + 1}. ${s}`)
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      const original = el.copyReportBtn.textContent;
      el.copyReportBtn.textContent = 'Copied!';
      setTimeout(() => {
        el.copyReportBtn.textContent = original;
      }, 1800);
    } catch {
      showAlert(el.formAlert, 'Could not copy to clipboard in this browser context.');
    }
  }

  function handleDownloadJson() {
    if (!state.currentReport) return;
    const exportPayload = {
      ...state.currentReport,
      _meta: state.currentReport._meta
        ? {
            mode: state.currentReport._meta.mode,
            grounded: state.currentReport._meta.grounded,
            sources: state.currentReport._meta.sources,
            searchQueries: state.currentReport._meta.searchQueries,
            analyzedAt: state.currentReport._meta.analyzedAt,
            inputPreview: state.currentReport._meta.inputPreview
          }
        : undefined
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `verity-report-${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  /* ------------------------------------------------------------------------
     Utility Helpers
     ------------------------------------------------------------------------ */
  function safeUrl(raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.href;
      }
    } catch {
      // invalid URL
    }
    return null;
  }

  function showAlert(target, message, variant = 'error') {
    target.textContent = message;
    target.className = 'inline-alert';
    if (variant === 'success') target.classList.add('success');
    if (variant === 'info') target.classList.add('info');
    target.hidden = false;
  }

  function hideAlert(target) {
    target.hidden = true;
    target.textContent = '';
  }

  document.addEventListener('DOMContentLoaded', init);
})();
