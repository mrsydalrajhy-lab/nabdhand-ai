/* ============================================================
   1. SCROLL PROGRESS & REVEAL ANIMATIONS
   ============================================================ */
const progressEl = document.getElementById('scrollProgress');
window.addEventListener('scroll', () => {
  const doc = document.documentElement;
  const maxScroll = doc.scrollHeight - doc.clientHeight;
  if (maxScroll > 0) {
    const scrolled = (doc.scrollTop / maxScroll) * 100;
    progressEl.style.width = Math.min(100, Math.max(0, scrolled)) + '%';
  }
}, { passive: true });

const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) entry.target.classList.add('visible');
  });
}, { threshold: 0.12 });

document.querySelectorAll('.reveal').forEach(el => revealObserver.observe(el));

/* ============================================================
   2. CAD FULLSCREEN TOGGLE
   ============================================================ */
function toggleCadFullscreen() {
  const box = document.getElementById('cadViewerBox');
  if (!document.fullscreenElement) {
    if (box.requestFullscreen) box.requestFullscreen();
  } else {
    if (document.exitFullscreen) document.exitFullscreen();
  }
}

/* ============================================================
   3. INTERACTIVE PARTICLE HAND (Calm, Weighted Physics + 5s Pulse)
   ============================================================ */
(function initParticleHand() {
  const canvas = document.getElementById('particleHandCanvas');
  const ctx = canvas.getContext('2d');

  let width, height, dpr;
  let particles = [];
  // Tight, composed repulsion radius
  const mouse = { x: -9999, y: -9999, radius: 36, active: false };
  let startTime = performance.now();

  function buildSlantedHandMask(w, h) {
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');

    const scale = Math.min(w, h) / 365;
    octx.save();
    octx.translate(w / 2 + 6 * scale, h / 2 + 12 * scale);
    octx.rotate(-0.14);
    octx.scale(scale, scale);

    octx.fillStyle = '#000';
    octx.lineCap = 'round';
    octx.lineJoin = 'round';

    // Tapered Forearm
    octx.beginPath();
    octx.moveTo(-30, 54);
    octx.lineTo(30, 54);
    octx.lineTo(44, 176);
    octx.lineTo(-42, 176);
    octx.closePath();
    octx.fill();

    // Sculpted Palm
    octx.beginPath();
    octx.roundRect(-52, -32, 104, 96, 30);
    octx.fill();

    // 5 Articulated Fingers
    const fingers = [
      { x1: -44, y1: 30, cx: -86, cy: 6, x2: -104, y2: -28, w: 21 },
      { x1: -36, y1: -26, cx: -48, cy: -84, x2: -54, y2: -146, w: 18 },
      { x1: -10, y1: -30, cx: -14, cy: -96, x2: -16, y2: -166, w: 19 },
      { x1: 18,  y1: -26, cx: 22,  cy: -88, x2: 24,  y2: -152, w: 18 },
      { x1: 42,  y1: -12, cx: 52,  cy: -62, x2: 58,  y2: -116, w: 15 }
    ];

    fingers.forEach(f => {
      octx.strokeStyle = '#000';
      octx.lineWidth = f.w;
      octx.beginPath();
      octx.moveTo(f.x1, f.y1);
      octx.quadraticCurveTo(f.cx, f.cy, f.x2, f.y2);
      octx.stroke();
    });

    octx.restore();

    const imgData = octx.getImageData(0, 0, w, h).data;
    const step = Math.max(4, Math.floor(Math.min(w, h) / 112));
    const pts = [];

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (imgData[(y * w + x) * 4 + 3] > 128) {
          pts.push({ x, y });
        }
      }
    }
    return pts;
  }

  function setup() {
    const rect = canvas.parentElement.getBoundingClientRect();
    width = Math.max(280, Math.floor(rect.width));
    height = Math.max(280, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const targets = buildSlantedHandMask(width, height);
    const palette = ['#1E3A8A', '#1D4ED8', '#2563EB', '#0284C7'];

    particles = targets.map((t, idx) => {
      const isRed = (idx % 12 === 0);
      return {
        tx: t.x,
        ty: t.y,
        x: t.x + (Math.random() - 0.5) * 70,
        y: height + 18 + Math.random() * 160,
        vx: 0,
        vy: 0,
        size: isRed ? 1.45 : 1.25,
        color: isRed ? '#BE123C' : palette[idx % palette.length],
        ease: 0.042 + Math.random() * 0.022
      };
    });
    startTime = performance.now();
  }

  function animate(now) {
    ctx.clearRect(0, 0, width, height);

    const elapsed = (now - startTime) / 1000;
    const cycle = elapsed % 5.0;
    const pulseActive = cycle < 1.35;
    const pulseY = height - (cycle / 1.35) * (height + 80) + 40;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Calm spring return
      p.vx += (p.tx - p.x) * p.ease;
      p.vy += (p.ty - p.y) * p.ease;

      // Weighted, gentle mouse parting (no erratic scattering)
      if (mouse.active) {
        const mdx = p.x - mouse.x;
        const mdy = p.y - mouse.y;
        const dist = Math.hypot(mdx, mdy);
        if (dist < mouse.radius && dist > 0.01) {
          const force = Math.pow((mouse.radius - dist) / mouse.radius, 1.6);
          const push = force * 3.8;
          p.vx += (mdx / dist) * push;
          p.vy += (mdy / dist) * push;
        }
      }

      // High damping for composed, heavy feel
      p.vx *= 0.80;
      p.vy *= 0.80;
      p.x += p.vx;
      p.y += p.vy;

      let glow = 0;
      if (pulseActive) {
        const dPulse = Math.abs(p.y - pulseY);
        if (dPulse < 26) glow = 1 - dPulse / 26;
      }

      const s = p.size + glow * 1.05;
      ctx.fillStyle = glow > 0.35 ? '#E11D48' : p.color;
      ctx.globalAlpha = 0.84 + glow * 0.16;
      ctx.beginPath();
      ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
      ctx.fill();
    }

    requestAnimationFrame(animate);
  }

  canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.active = true;
  });
  canvas.addEventListener('mouseleave', () => { mouse.active = false; });

  canvas.addEventListener('touchmove', e => {
    const rect = canvas.getBoundingClientRect();
    const t = e.touches[0];
    mouse.x = t.clientX - rect.left;
    mouse.y = t.clientY - rect.top;
    mouse.active = true;
  }, { passive: true });
  canvas.addEventListener('touchend', () => { mouse.active = false; });

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(setup, 180);
  });

  setup();
  requestAnimationFrame(animate);
})();

/* ============================================================
   4. INTERACTIVE EMG WAVEFORM & SERVO SIMULATOR
   ============================================================ */
const GESTURES = {
  0: { en: 'Full Fist', ar: 'قبضة كاملة', f1: 'F1: 0.99', peak: '±108 µV', angles: [90, 90, 90, 90, 90], amp: 1.0, freq: 0.42 },
  1: { en: 'Two Fingers', ar: 'إصبعان', f1: 'F1: 0.96', peak: '±62 µV', angles: [90, 0, 0, 90, 90], amp: 0.58, freq: 0.28 },
  2: { en: 'Open Hand', ar: 'فتح اليد', f1: 'F1: 0.95', peak: '±55 µV', angles: [0, 0, 0, 0, 0], amp: 0.50, freq: 0.55 },
  3: { en: 'Light Grip', ar: 'إمساك خفيف', f1: 'F1: 0.94', peak: '±48 µV', angles: [55, 55, 10, 10, 10], amp: 0.44, freq: 0.34 }
};

let currentGesture = 0;
let currentLang = 'en';
let wavePhase = 0;

const waveCanvas = document.getElementById('emgWaveCanvas');
const wctx = waveCanvas.getContext('2d');

function updateGestureUI(id) {
  currentGesture = id;
  const g = GESTURES[id];
  document.getElementById('predClass').textContent = g[currentLang];
  document.getElementById('predConf').textContent = g.f1;
  document.getElementById('wavePeak').textContent = g.peak;

  g.angles.forEach((deg, idx) => {
    document.getElementById('bar' + idx).style.width = Math.max(6, (deg / 90) * 100) + '%';
    document.getElementById('deg' + idx).textContent = deg + '°';
  });

  document.querySelectorAll('#gestureTabs .g-btn').forEach(b => {
    b.classList.toggle('active', Number(b.dataset.gesture) === id);
  });
}

document.querySelectorAll('#gestureTabs .g-btn').forEach(btn => {
  btn.addEventListener('click', () => updateGestureUI(Number(btn.dataset.gesture)));
});

function drawEMGWave() {
  const rect = waveCanvas.getBoundingClientRect();
  const w = Math.max(260, Math.floor(rect.width));
  const h = 170;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (waveCanvas.width !== w * dpr) {
    waveCanvas.width = w * dpr;
    waveCanvas.height = h * dpr;
  }
  wctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  wctx.clearRect(0, 0, w, h);

  wctx.strokeStyle = '#E2E8F0';
  wctx.lineWidth = 1;
  for (let y = 25; y < h; y += 30) {
    wctx.beginPath();
    wctx.moveTo(0, y);
    wctx.lineTo(w, y);
    wctx.stroke();
  }

  const g = GESTURES[currentGesture];
  wctx.strokeStyle = '#1D4ED8';
  wctx.lineWidth = 2;
  wctx.beginPath();
  const mid = h / 2;
  for (let x = 0; x <= w; x += 4) {
    const t = x * g.freq + wavePhase;
    const burst = Math.sin(x * 0.035 + wavePhase * 0.25);
    const y = mid + (Math.sin(t) * 32 + Math.cos(t * 2.3) * 18) * g.amp * (0.45 + 0.55 * Math.abs(burst));
    if (x === 0) wctx.moveTo(x, y);
    else wctx.lineTo(x, y);
  }
  wctx.stroke();

  wavePhase += 0.07;
  requestAnimationFrame(drawEMGWave);
}
requestAnimationFrame(drawEMGWave);

/* ============================================================
   5. LIGHTBOX & ACTIVE SECTION OBSERVER
   ============================================================ */
function openLightbox(img) {
  document.getElementById('lightboxImg').src = img.src;
  document.getElementById('lightbox').classList.add('open');
}

const sections = document.querySelectorAll('section[id]');
const navLinks = document.querySelectorAll('.rail-link');

const sectionObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      navLinks.forEach(l => l.classList.toggle('active', l.dataset.section === entry.target.id));
    }
  });
}, { threshold: 0.35 });

sections.forEach(sec => sectionObserver.observe(sec));

/* ============================================================
   6. BILINGUAL (EN / AR) FORMAL COPY & SMOOTH FADE
   ============================================================ */
const TOOLTIPS = {
  en: { overview: 'Overview', mission: 'The Story', 'ai-engine': 'AI Lab', mechatronics: 'Circuit & 3D', team: 'Roadmap & Team' },
  ar: { overview: 'البداية', mission: 'القصة', 'ai-engine': 'مختبر الذكاء', mechatronics: 'المحاكاة والتصميم', team: 'المسار والفريق' }
};

const TRANSLATIONS = {
  en: {
    topBrand: 'NabdHand',
    topCenter: 'Open-Source Smart Prosthetic Hand Prototype',
    heroEyebrow: 'An Initial Step Toward Accessible Smart Prosthetics',
    heroTitle: 'Restoring Motion Through <span class="accent">Accessible Bionic</span> Design.',
    heroLead: 'An open-source prototype for a low-cost smart prosthetic hand developed in Yemen, combining a 96.02% accurate muscle-signal classifier with five-finger servo control and a 3D-printable mechanical structure.',
    btnTrySim: 'Test Live Circuit',
    btnExploreAI: 'Explore AI Lab',
    btnGithub: 'Source Code ↗',
    m1: 'Model Accuracy', m2: 'Muscle Samples', m3: 'Independent Fingers', m4: 'Target Local Cost',
    idx02: '02 · The Story',
    missionTitle: 'Where This Idea Began',
    missionSub: 'This is what we were able to build today with our current means, laying an open foundation for future development.',
    missionQuote: '"The idea began when we saw children who had no part in this war and no fault in it, yet lost their limbs while simply wanting to play, write, and live their dreams."',
    missionP1: 'Across Yemen, years of conflict and landmines have left thousands of civilians, including children, living without a hand. They wish to hold a pen, play with their peers, and live with dignity, yet their families cannot afford the cost of smart prosthetic limbs.',
    missionP2: 'Commercial smart prosthetic hands that respond to muscle signals cost tens of thousands of dollars globally. When imported into Yemen through intermediaries, shipping barriers and the absence of local maintenance place them completely beyond the reach of ordinary families.',
    missionP3: 'We state this clearly: this prototype has not yet solved the problem. It is what we could accomplish today with the tools available to us, published openly so that through future development, local manufacturing, and community support, it can become far more affordable, reliable, and accessible.',
    costTitle: 'Estimated Cost Gap',
    c1: 'Commercial Smart Hand Globally',
    c2: 'Imported Motorized Limb in Yemen',
    c3: 'Target Local 3D-Printed Build',
    impactNote: '<strong>Open for Future Support:</strong> Every model, circuit diagram, and 3D design presented here is openly documented, ready for local workshops, volunteers, or supporters to help turn into a physical limb.',
    st1: 'Step 01', p1Title: 'Reading Muscle Signals', p1Desc: 'Surface sensors capture tiny electrical signals from forearm muscles across 8 channels and 8 time steps, forming 64 numerical features.',
    st2: 'Step 02', p2Title: 'AI Gesture Classification', p2Desc: 'Our trained HistGradientBoosting model classifies the intended hand movement with 96.02% accuracy on unseen test data.',
    st3: 'Step 03', p3Title: 'Five-Finger Actuation', p3Desc: 'The controller translates each classification into servo angles from 0 to 90 degrees to drive five independent fingers inside a 3D-printed frame.',
    idx03: '03 · Artificial Intelligence Lab',
    aiTitle: 'Muscle Signal Classification',
    aiSub: 'Trained and evaluated on 11,678 real muscle-signal recordings across four hand gestures using standardized pipelines.',
    labTitle: 'Interactive Gesture Simulator',
    labSub: 'Select a gesture to inspect its signal pattern, model precision, and target finger angles.',
    g0: 'Full Fist', g1: 'Two Fingers', g2: 'Open Hand', g3: 'Light Grip',
    waveTitle: 'Muscle Signal Waveform', predLabel: 'Model Prediction',
    fThumb: 'Thumb', fIndex: 'Index', fMiddle: 'Middle', fRing: 'Ring', fPinky: 'Pinky',
    ch1Title: 'Algorithm Comparison', ch1Desc: 'HistGradientBoosting achieved 96.02% accuracy, outperforming Extra Trees at 94.61% and Random Forest at 92.29%.',
    ch2Title: 'Confusion Matrix', ch2Desc: 'Evaluated on 2,336 unseen test samples with strong diagonal accuracy across all four hand gestures.',
    ch3Title: 'Raw Muscle Signal Patterns', ch3Desc: 'Distinct electrical patterns across eight forearm channels enable reliable separation between gestures.',
    idx04: '04 · Simulation & 3D Design',
    mechaTitle: 'Live Circuit & Mechanical Structure',
    mechaSub: 'Test the five-finger electronic control circuit directly below, and inspect the complete 3D mechanical model in Onshape.',
    wokwiTitle: 'Live Five-Servo Control Circuit', badgeLive: 'Live Simulation',
    wokwiHint: 'Press Play, use the two green buttons to open and close the hand, or type 1 to 5, o, or c in the lower bar.',
    btnOpenWokwi: 'Open Fullscreen ↗',
    cadTitle: '3D Hand & Forearm Model', badge3d: '3D Design',
    sp1: 'Design Platform', sp2: 'Active Channels', sp2v: '5 Independent Fingers', sp3: 'Control Pins', sp4: 'Access Mode', sp4v: 'Public View-Only',
    btnOpenCAD: 'Inspect 3D Model in Onshape ↗',
    idx05: '05 · Future Path & Team',
    teamTitle: 'What We Built and What Comes Next',
    teamSub: 'Clear roles, open documentation, and a realistic roadmap from today\'s digital prototype to a physical hand.',
    ph1Tag: 'Phase 01 · Completed', ph1Title: 'Digital Prototype & AI Model', ph1Desc: 'Trained the muscle-signal model to 96.02% accuracy, verified the five-finger control circuit, and completed the 3D mechanical model.',
    ph2Tag: 'Phase 02 · Next', ph2Title: 'Local 3D-Printed Unit', ph2Desc: 'Printing the physical structure locally, assembling affordable motors and surface sensors, and validating real-time response.',
    ph3Tag: 'Phase 03 · Future', ph3Title: 'Wider Access & Lower Limbs', ph3Desc: 'Collaborating with supporters and local workshops to reach families in need and expand the open design to lower limbs.',
    omarName: 'Omar Saeed Mohammed Ali Rageh',
    omarRole: 'AI Model, Data Analysis & Web Platform',
    omarBio: 'Developed the muscle-signal classification pipeline, benchmarked three machine learning algorithms to reach 96.02% accuracy, generated the evaluation charts, and designed and built this interactive showcase.',
    ot1: 'AI Modeling', ot2: 'Signal Analysis', ot3: 'Web Development',
    abdName: 'Abdullah Abdulkareem Abdullah Naji',
    abdRole: '3D Mechanical Design & Control Circuit',
    abdBio: 'Designed the five-channel servo control circuit and its actuation firmware in Wokwi, and engineered the complete 3D-printable prosthetic hand and forearm model in Onshape.',
    at1: '3D Design', at2: 'Circuit Control', at3: 'Embedded Code'
  },
  ar: {
    topBrand: 'نبض',
    topCenter: 'نموذج أولي مفتوح المصدر ليد صناعية ذكية',
    heroEyebrow: 'الخطوة الأولى نحو أطراف ذكية في متناول الجميع',
    heroTitle: 'إعادة الحركة عبر <span class="accent">تصميم ذكي</span> يفتح باب الأمل.',
    heroLead: 'نموذج أولي مفتوح المصدر ليد صناعية ذكية منخفضة التكلفة طُوِّر في اليمن، يجمع بين نموذج ذكاء اصطناعي يقرأ إشارات العضلات بدقة 96.02% ونظام تحكم بخمسة أصابع وهيكل قابل للطباعة ثلاثية الأبعاد.',
    btnTrySim: 'جرّب الدائرة الحية',
    btnExploreAI: 'استكشف مختبر الذكاء',
    btnGithub: 'الملفات والكود ↗',
    m1: 'دقة النموذج', m2: 'عينة عضلية', m3: 'أصابع مستقلة', m4: 'التكلفة المستهدفة',
    idx02: '02 · القصة',
    missionTitle: 'من أين بدأت هذه الفكرة',
    missionSub: 'هذا ما استطعنا إنجازه اليوم بإمكاناتنا الحالية، وبإذن الله نواصل تطويره وتوسيعه مستقبلاً.',
    missionQuote: '«بدأت الفكرة حين رأينا أطفالاً لا ذنب لهم في هذه الحرب ولا دخل لهم فيها، فقدوا أطرافهم بينما كل ما يريدونه هو أن يلعبوا ويكتبوا ويعيشوا أحلامهم.»',
    missionP1: 'في اليمن، خلّفت سنوات الحرب والألغام آلاف المصابين ببتر في الأطراف، وبينهم أطفال يحملون أحلاماً بسيطة مثل الإمساك بقلم أو اللعب مع أقرانهم، غير أن إمكانات أسرهم لا تسمح بتوفير طرف صناعي ذكي.',
    missionP2: 'الأطراف الصناعية الذكية التي تستجيب لإشارات العضلات تُباع عالمياً بعشرات الآلاف من الدولارات، وعند استيرادها إلى اليمن تتضاعف العوائق بسبب الوساطة والشحن وغياب الصيانة المحلية، فتصبح بعيدة المنال عن الأسر البسيطة.',
    missionP3: 'نقولها بوضوح وصدق: هذا النموذج لم يحل المشكلة بعد، بل هو ما قدرنا عليه اليوم بما نملك من أدوات ومعرفة، نضعه مفتوحاً أمام الجميع ليكون أساساً عملياً نطوره مستقبلاً بإذن الله ونسعى لدعمه حتى يصبح أرخص وأقوى ويصل إلى من يحتاجه فعلاً.',
    costTitle: 'مقارنة تقديرية لفجوة التكلفة',
    c1: 'يد ذكية تجارية عالمياً',
    c2: 'طرف إلكتروني مستورد في اليمن',
    c3: 'التكلفة المستهدفة للتصنيع المحلي',
    impactNote: '<strong>مفتوح للدعم والتطوير:</strong> جميع ملفات التدريب والدائرة الإلكترونية والتصميم ثلاثي الأبعاد موثقة بوضوح، لتسهيل تحويل المشروع إلى واقع ملموس عند توفر الدعم أو الورش المحلية.',
    st1: 'الخطوة الأولى', p1Title: 'قراءة إشارات العضلات', p1Desc: 'تلتقط الحساسات السطحية نبضات كهربائية دقيقة من عضلات الساعد عبر 8 قنوات و8 لحظات زمنية لتكوين 64 قيمة رقمية.',
    st2: 'الخطوة الثانية', p2Title: 'التصنيف بالذكاء الاصطناعي', p2Desc: 'يقوم النموذج المدرَّب بتمييز الحركة المقصودة لليد بدقة اختبار بلغت 96.02% على بيانات لم يرها سابقاً.',
    st3: 'الخطوة الثالثة', p3Title: 'تحريك الأصابع الخمسة', p3Desc: 'يترجم المتحكم كل قرار إلى زوايا دقيقة من 0 إلى 90 درجة لتحريك خمسة محركات مستقلة داخل هيكل مطبوع ثلاثياً.',
    idx03: '03 · مختبر الذكاء الاصطناعي',
    aiTitle: 'تصنيف إشارات العضلات',
    aiSub: 'تم تدريب النموذج واختباره على 11,678 تسجيلاً حقيقياً لإشارات العضلات عبر أربع حركات مختلفة لليد.',
    labTitle: 'محاكي التنبؤ التفاعلي',
    labSub: 'اختر إحدى الحركات الأربع لمشاهدة شكل الإشارة، ودقة التنبؤ، وزوايا الأصابع الخمسة.',
    g0: 'قبضة كاملة', g1: 'إصبعان', g2: 'فتح اليد', g3: 'إمساك خفيف',
    waveTitle: 'موجة إشارة العضلة', predLabel: 'تنبؤ النموذج',
    fThumb: 'الإبهام', fIndex: 'السبابة', fMiddle: 'الوسطى', fRing: 'البنصر', fPinky: 'الخنصر',
    ch1Title: 'مقارنة الخوارزميات', ch1Desc: 'حقق النموذج الأفضل دقة 96.02% متفوقاً على الخوارزميتين الأخريين اللتين سجلتا 94.61% و92.29%.',
    ch2Title: 'مصفوفة الالتباس', ch2Desc: 'اختُبر النموذج على 2,336 عينة غير مرئية سابقاً وأظهر دقة عالية ومتوازنة عبر الحركات الأربع.',
    ch3Title: 'أنماط إشارات العضلات', ch3Desc: 'تظهر فروق واضحة في السعة الكهربائية عبر القنوات الثماني مما يمكّن النموذج من التفريق بين الحركات.',
    idx04: '04 · المحاكاة والتصميم ثلاثي الأبعاد',
    mechaTitle: 'الدائرة الحية والهيكل الميكانيكي',
    mechaSub: 'جرّب دائرة التحكم بالأصابع الخمسة مباشرة في الأسفل، واستعرض التصميم ثلاثي الأبعاد الكامل.',
    wokwiTitle: 'دائرة التحكم الحية بخمسة محركات', badgeLive: 'محاكاة حية',
    wokwiHint: 'اضغط زر التشغيل، ثم استخدم الزرين الأخضرين لفتح وإغلاق اليد، أو اكتب الأرقام من 1 إلى 5 في الشريط السفلي.',
    btnOpenWokwi: 'فتح بشاشة كاملة ↗',
    cadTitle: 'المجسم ثلاثي الأبعاد لليد والساعد', badge3d: 'تصميم ثلاثي الأبعاد',
    sp1: 'منصة التصميم', sp2: 'قنوات الحركة', sp2v: '5 أصابع مستقلة', sp3: 'منافذ التحكم', sp4: 'صلاحية الوصول', sp4v: 'للعرض فقط',
    btnOpenCAD: 'استعراض المجسم ثلاثي الأبعاد ↗',
    idx05: '05 · المسار المستقبلي والفريق',
    teamTitle: 'ما أنجزناه وما نطمح إليه',
    teamSub: 'أدوار واضحة وتوثيق مفتوح وخطوات واقعية للانتقال من النموذج الرقمي إلى يد حقيقية.',
    ph1Tag: 'المرحلة الأولى · مكتملة', ph1Title: 'النموذج الرقمي والذكاء الاصطناعي', ph1Desc: 'تدريب نموذج تصنيف إشارات العضلات بدقة 96.02%، والتحقق من دائرة الخمسة أصابع، وإنجاز التصميم ثلاثي الأبعاد.',
    ph2Tag: 'المرحلة الثانية · القادمة', ph2Title: 'الطباعة المحلية والتجربة الواقعية', ph2Desc: 'طباعة الهيكل محلياً وتركيب المحركات والحساسات السطحية الاقتصادية واختبار الاستجابة اللحظية.',
    ph3Tag: 'المرحلة الثالثة · مستقبلاً', ph3Title: 'التوسع المجتمعي والأطراف السفلية', ph3Desc: 'التعاون مع الداعمين والورش المحلية لإيصال الأطراف للمحتاجين وتوسيع الفكرة لتشمل الأطراف السفلية.',
    omarName: 'عمر سعيد محمد علي راجح',
    omarRole: 'الذكاء الاصطناعي وتحليل البيانات وبناء الموقع',
    omarBio: 'تولى تجهيز بيانات إشارات العضلات، ومقارنة ثلاث خوارزميات للوصول إلى دقة 96.02%، واستخراج الرسوم التقييمية، وتصميم وبرمجة منصة العرض التفاعلية.',
    ot1: 'نماذج الذكاء', ot2: 'تحليل الإشارات', ot3: 'تطوير الويب',
    abdName: 'عبد الله عبد الكريم عبد الله ناجي',
    abdRole: 'التصميم ثلاثي الأبعاد ودائرة التحكم',
    abdBio: 'تولى تصميم دائرة التحكم بالمحركات الخمسة وبرمجتها في المحاكي الإلكتروني، وتصميم الهيكل الميكانيكي ثلاثي الأبعاد لليد والساعد.',
    at1: 'تصميم ثلاثي الأبعاد', at2: 'دوائر التحكم', at3: 'برمجة المتحكم'
  }
};

function applyLanguage(lang) {
  currentLang = lang;
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'ar' ? 'rtl' : 'ltr';

  const dict = TRANSLATIONS[lang];
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const key = el.getAttribute('data-i18n');
    if (dict[key]) el.innerHTML = dict[key];
  });

  navLinks.forEach(link => {
    const sec = link.getAttribute('data-section');
    if (TOOLTIPS[lang][sec]) link.setAttribute('data-tooltip', TOOLTIPS[lang][sec]);
  });

  document.getElementById('langToggle').textContent = lang === 'en' ? 'العربية' : 'English';
  updateGestureUI(currentGesture);
}

document.getElementById('langToggle').addEventListener('click', () => {
  document.body.classList.add('lang-fading');
  setTimeout(() => {
    applyLanguage(currentLang === 'en' ? 'ar' : 'en');
    document.body.classList.remove('lang-fading');
  }, 200);
});

applyLanguage('en');
