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
   2. CAD FULLSCREEN TOGGLE (Native + iOS/Mobile CSS Fallback)
   ============================================================ */
function toggleCadFullscreen() {
  const box = document.getElementById('cadViewerBox');
  if (!box) return;

  const isCssFs = box.classList.contains('is-fullscreen');
  if (document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
    box.classList.remove('is-fullscreen');
    return;
  }
  if (isCssFs) {
    box.classList.remove('is-fullscreen');
    return;
  }

  if (box.requestFullscreen) {
    box.requestFullscreen().catch(() => {
      box.classList.add('is-fullscreen');
    });
  } else {
    box.classList.add('is-fullscreen');
  }
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    const box = document.getElementById('cadViewerBox');
    if (box) box.classList.remove('is-fullscreen');
  }
});

/* ============================================================
   3. 3D INTERACTIVE PARTICLE HAND
      - Converges calmly from top & bottom
      - True pseudo-3D depth projection & subtle tilt
      - Weighted, tight mouse parting + 5s upward pulse
   ============================================================ */
(function initParticleHand() {
  const canvas = document.getElementById('particleHandCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  let width, height, dpr;
  let particles = [];
  const mouse = { x: -9999, y: -9999, radius: 34, active: false };
  const tilt = { rx: 0, ry: 0, targetRx: 0, targetRy: 0 };
  let startTime = performance.now();

  function build3DHandPoints(w, h) {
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

    // 5 Articulated Fingers (natural curve, not over-splayed)
    const fingers = [
      { x1: -44, y1: 30, cx: -82, cy: 10,  x2: -98, y2: -22,  w: 21 },
      { x1: -34, y1: -26, cx: -44, cy: -80, x2: -49, y2: -140, w: 18 },
      { x1: -10, y1: -30, cx: -13, cy: -92, x2: -15, y2: -158, w: 19 },
      { x1: 17,  y1: -26, cx: 20,  cy: -84, x2: 22,  y2: -146, w: 18 },
      { x1: 40,  y1: -14, cx: 48,  cy: -60, x2: 53,  y2: -112, w: 15 }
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
    const step = Math.max(4, Math.floor(Math.min(w, h) / 114));
    const pts = [];

    const cx = w / 2;
    const cy = h / 2;

    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        if (imgData[(y * w + x) * 4 + 3] > 128) {
          const dx = x - cx;
          const dy = y - cy;
          // Subtle cylindrical 3D volume across palm/forearm and fingers
          const radial = Math.max(0, 1 - Math.hypot(dx, dy) / (Math.min(w, h) * 0.48));
          const zBase = (Math.sin(dx * 0.03) * 0.5 + 0.5) * 34 * radial + (Math.random() - 0.5) * 18;
          pts.push({ x: dx, y: dy, z: zBase });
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

    const targets = build3DHandPoints(width, height);
    const palette = ['#1E3A8A', '#1D4ED8', '#2563EB', '#0284C7'];
    const cx = width / 2;
    const cy = height / 2;

    particles = targets.map((t, idx) => {
      const fromTop = idx % 2 === 0;
      const isRed = idx % 13 === 0;
      return {
        tx: t.x,
        ty: t.y,
        tz: t.z,
        x: t.x + (Math.random() - 0.5) * 48,
        y: fromTop ? (-cy - 30 - Math.random() * 140) : (cy + 30 + Math.random() * 140),
        z: t.z + (Math.random() - 0.5) * 60,
        vx: 0,
        vy: 0,
        vz: 0,
        size: isRed ? 1.45 : 1.22,
        color: isRed ? '#B91C3B' : palette[idx % palette.length],
        ease: 0.034 + Math.random() * 0.018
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

    // Gentle idle 3D breathing + pointer tilt
    const idleYaw = Math.sin(elapsed * 0.55) * 0.16;
    const idlePitch = Math.cos(elapsed * 0.42) * 0.06;

    if (mouse.active) {
      const nx = (mouse.x / width - 0.5) * 2;
      const ny = (mouse.y / height - 0.5) * 2;
      tilt.targetRy = nx * 0.28;
      tilt.targetRx = -ny * 0.16;
    } else {
      tilt.targetRy = idleYaw;
      tilt.targetRx = idlePitch;
    }

    tilt.rx += (tilt.targetRx - tilt.rx) * 0.06;
    tilt.ry += (tilt.targetRy - tilt.ry) * 0.06;

    const cosY = Math.cos(tilt.ry);
    const sinY = Math.sin(tilt.ry);
    const cosX = Math.cos(tilt.rx);
    const sinX = Math.sin(tilt.rx);

    const cx = width / 2;
    const cy = height / 2;
    const fov = 560;

    const projected = [];

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];

      // Calm spring convergence from top & bottom
      p.vx += (p.tx - p.x) * p.ease;
      p.vy += (p.ty - p.y) * p.ease;
      p.vz += (p.tz - p.z) * p.ease;

      // Rotate 3D coordinates before screen-space mouse check
      const x1 = p.x * cosY - p.z * sinY;
      const z1 = p.x * sinY + p.z * cosY;
      const y2 = p.y * cosX - z1 * sinX;
      const z2 = p.y * sinX + z1 * cosX;

      const scale3d = fov / (fov + z2 + 120);
      let sx = cx + x1 * scale3d;
      let sy = cy + y2 * scale3d;

      // Weighted, composed mouse parting (no erratic scattering)
      if (mouse.active) {
        const mdx = sx - mouse.x;
        const mdy = sy - mouse.y;
        const dist = Math.hypot(mdx, mdy);
        if (dist < mouse.radius && dist > 0.01) {
          const force = Math.pow((mouse.radius - dist) / mouse.radius, 1.7);
          const push = force * 3.1;
          p.vx += (mdx / dist) * push;
          p.vy += (mdy / dist) * push;
        }
      }

      // High damping for composed, heavy feel
      p.vx *= 0.82;
      p.vy *= 0.82;
      p.vz *= 0.82;
      p.x += p.vx;
      p.y += p.vy;
      p.z += p.vz;

      let glow = 0;
      if (pulseActive) {
        const dPulse = Math.abs(sy - pulseY);
        if (dPulse < 28) glow = 1 - dPulse / 28;
      }

      projected.push({
        sx,
        sy,
        z: z2,
        scale3d,
        size: p.size,
        color: p.color,
        glow
      });
    }

    // Back-to-front depth sorting for natural 3D layering
    projected.sort((a, b) => a.z - b.z);

    for (let i = 0; i < projected.length; i++) {
      const pt = projected[i];
      const depthAlpha = Math.max(0.32, Math.min(0.96, 0.58 + pt.z / 130));
      const r = (pt.size + pt.glow * 1.05) * Math.max(0.75, Math.min(1.3, pt.scale3d));

      ctx.fillStyle = pt.glow > 0.35 ? '#E11D48' : pt.color;
      ctx.globalAlpha = Math.min(1, depthAlpha + pt.glow * 0.2);
      ctx.beginPath();
      ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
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
    heroLead: 'An open-source digital prototype for a low-cost smart prosthetic hand initiated in Taiz, Yemen, bringing together muscle-signal classification, five-finger servo control, and a 3D-printable mechanical structure.',
    btnTrySim: 'Test Live Circuit',
    btnExploreAI: 'Explore AI Lab',
    btnGithub: 'Source Code ↗',
    m1: 'Test Accuracy', m2: 'EMG Samples', m3: 'Independent Fingers', m4: 'Classified Gestures',
    idx02: '02 · The Story',
    missionTitle: 'Where This Idea Began',
    missionSub: 'We have not solved this problem yet. This is simply what we could build today while learning, so a real path can begin.',
    missionQuote: '"Inside the hospitals of Taiz, you see children who had no part in the war and no fault in any of it, losing their limbs at an age when they should only be holding a pen and playing."',
    missionP1: 'Living through war and siege in Taiz, we witnessed firsthand the painful difference between types of amputation. A child who loses a leg can sometimes receive a simple, lightweight prosthetic to help them stand and walk again. A child who loses a hand is usually left with no functional replacement at all, unable to write their schoolwork or rely on themselves, because commercial smart hands remain far beyond what ordinary families here can afford.',
    missionP2: 'We also understand a real dilemma in charitable support. Donors naturally prefer funding a ready-made imported limb, even at a very high cost, because it solves an urgent need for one child today. That instinct is completely understandable. Yet over the longer term, if resources spent importing one or two commercial limbs are pooled into local development and open designs, they could open the door to helping three children or more at a far lower cost.',
    missionP3: 'We say this plainly and without exaggeration: what we built here has not solved the problem, not even a small fraction of it. Turning a digital prototype into a safe, physical hand in Yemen requires fabrication workshops, specialized tools, and rigorous testing that are difficult to access today. This project is simply a first glimpse and what we were able to accomplish while still students. We keep every file open, and once we complete our studies, we intend to continue developing and testing it until a practical, low-cost local solution becomes possible.',
    realityTitle: 'Context & Current Scope',
    r1Title: 'Global Access Gap',
    r1Desc: 'Reports by the WHO and ICRC consistently highlight that high commercial prices and a lack of local maintenance keep assistive prosthetics out of reach for most people in conflict-affected and low-income regions.',
    r2Title: 'Two Verified Digital Modules',
    r2Desc: 'Currently, the EMG classifier (Python) and the 5-finger servo circuit (Wokwi) operate and are validated independently. Connecting them on physical hardware is the focus of the next phase.',
    r3Title: 'Why Open-Source & 3D Printing?',
    r3Desc: 'Using open 3D-printable structures and widely available electronic components removes proprietary markups and makes future local assembly and repair feasible.',
    impactNote: '<strong>Open Foundation:</strong> All code, evaluation charts, circuit files, and 3D models are published openly for students, workshops, and supporters to build upon.',
    st1: 'Step 01', p1Title: 'Reading Muscle Signals', p1Desc: 'Surface EMG sensors record subtle electrical activity from forearm muscles across 8 channels and 8 time steps, producing 64 numerical features per sample.',
    st2: 'Step 02', p2Title: 'AI Gesture Classification', p2Desc: 'Our trained HistGradientBoosting model classifies four distinct hand gestures with 96.02% test accuracy on 2,336 unseen recorded samples.',
    st3: 'Step 03', p3Title: 'Five-Finger Actuation', p3Desc: 'The microcontroller translates each gesture into servo angles between 0 and 90 degrees to drive five independent fingers inside a 3D-printed frame.',
    idx03: '03 · Artificial Intelligence Lab',
    aiTitle: 'Muscle Signal Classification',
    aiSub: 'Trained and evaluated on 11,678 recorded forearm EMG samples across four hand gestures using standardized preprocessing pipelines.',
    labTitle: 'Gesture Output Demonstration',
    labSub: 'Illustrative view showing each gesture\'s recorded F1 score, signal pattern, and mapped finger angles.',
    g0: 'Full Fist', g1: 'Two Fingers', g2: 'Open Hand', g3: 'Light Grip',
    waveTitle: 'Illustrative EMG Waveform', predLabel: 'Classified Gesture',
    fThumb: 'Thumb', fIndex: 'Index', fMiddle: 'Middle', fRing: 'Ring', fPinky: 'Pinky',
    ch1Title: 'Algorithm Comparison', ch1Desc: 'HistGradientBoosting achieved 96.02% accuracy, outperforming Extra Trees at 94.61% and Random Forest at 92.29%.',
    ch2Title: 'Confusion Matrix', ch2Desc: 'Evaluated on 2,336 unseen test samples with strong diagonal accuracy across all four hand gestures.',
    ch3Title: 'Raw Muscle Signal Patterns', ch3Desc: 'Distinct electrical amplitudes across eight forearm channels enable reliable separation between gestures.',
    idx04: '04 · Simulation & 3D Design',
    mechaTitle: 'Live Circuit & Mechanical Structure',
    mechaSub: 'Test the five-finger electronic control circuit directly below, and inspect the full 3D mechanical model in Onshape.',
    wokwiTitle: 'Live Five-Servo Control Circuit', badgeLive: 'Live Simulation',
    wokwiHint: 'Press Play, use the two green buttons to open and close the hand, or type 1 to 5, o, or c in the lower bar.',
    btnOpenWokwi: 'Open Fullscreen ↗',
    cadTitle: '3D Hand & Forearm Model', badge3d: '3D Design',
    sp1: 'Design Platform', sp2: 'Active Channels', sp2v: '5 Independent Fingers', sp3: 'Control Pins', sp4: 'Access Mode', sp4v: 'Public View-Only',
    btnOpenCAD: 'Inspect 3D Model in Onshape ↗',
    idx05: '05 · Future Path & Team',
    teamTitle: 'What We Built and What Comes Next',
    teamSub: 'Clear roles, open files, and an honest path from today\'s student prototype to future physical development.',
    ph1Tag: 'Phase 01 · Completed', ph1Title: 'Digital Prototype & AI Model', ph1Desc: 'Trained the muscle-signal model to 96.02% test accuracy on recorded data, verified the five-finger control circuit, and completed the 3D mechanical model.',
    ph2Tag: 'Phase 02 · Next', ph2Title: 'Local 3D Print & Sensor Calibration', ph2Desc: 'Printing the physical structure locally, integrating affordable servos and fewer low-cost surface sensors, and retraining the model for real-time hardware response.',
    ph3Tag: 'Phase 03 · After Graduation', ph3Title: 'Sustained Local Development', ph3Desc: 'Dedicating deeper engineering work after graduation alongside local workshops and supporters to refine durability and reach families in need.',
    omarName: 'Omar Saeed Mohammed Ali Rageh',
    omarRole: 'AI Model, Data Analysis & Web Platform',
    omarBio: 'Built the muscle-signal classification pipeline, compared three machine learning algorithms to reach 96.02% test accuracy, generated the evaluation charts, and designed and developed this interactive showcase.',
    ot1: 'AI Modeling', ot2: 'Signal Analysis', ot3: 'Web Development',
    abdName: 'Abdullah Abdulkareem Abdullah Naji',
    abdRole: '3D Mechanical Design & Control Circuit',
    abdBio: 'Designed the five-channel servo control circuit and its actuation firmware in Wokwi, and engineered the full 3D-printable prosthetic hand and forearm model in Onshape.',
    at1: '3D Design', at2: 'Circuit Control', at3: 'Embedded Code'
  },
  ar: {
    topBrand: 'نبض',
    topCenter: 'نموذج أولي مفتوح المصدر ليد صناعية ذكية',
    heroEyebrow: 'خطوة أولية نحو أطراف ذكية في متناول من يحتاجها',
    heroTitle: 'إعادة الحركة عبر <span class="accent">تصميم ذكي</span> يفتح باب الأمل.',
    heroLead: 'نموذج أولي رقمي مفتوح المصدر ليد صناعية ذكية منخفضة التكلفة انطلق من تعز في اليمن، يجمع بين تصنيف إشارات العضلات والتحكم بخمسة أصابع وهيكل قابل للطباعة ثلاثية الأبعاد.',
    btnTrySim: 'جرّب الدائرة الحية',
    btnExploreAI: 'استكشف مختبر الذكاء',
    btnGithub: 'الملفات والكود ↗',
    m1: 'دقة الاختبار', m2: 'عينة عضلية', m3: 'أصابع مستقلة', m4: 'حركات مصنّفة',
    idx02: '02 · القصة',
    missionTitle: 'من أين بدأت هذه الفكرة',
    missionSub: 'لم نحل المشكلة بعد؛ هذا ببساطة ما استطعنا بناءه ونحن في مقاعد الدراسة لتبدأ خطوة حقيقية.',
    missionQuote: '«في مستشفيات تعز، ترى أطفالاً لا علاقة لهم بالحرب ولا ذنب لهم فيما جرى، فقدوا أطرافهم في عمر يفترض أن ينشغل فيه الطفل بقلم ودفتر وملعب.»',
    missionP1: 'عشنا في تعز حرباً وحصاراً جعلنا نرى عن قرب قسوة الفارق بين أنواع البتر. الطفل الذي يفقد ساقه قد يجد أحياناً طرفاً بسيطاً وخفيفاً يعينه على الوقوف والمشي، أما من يفقد يده فغالباً يبقى بلا بديل عملي يمكّنه من الكتابة أو خدمة نفسه، لأن الأيادي الذكية التجارية تفوق قدرة الأسر هنا بكثير.',
    missionP2: 'ونفهم أيضاً معضلة واقعية في مسار الدعم: يميل المتبرعون بطبيعة الحال إلى تمويل طرف جاهز ومستورد رغم كلفته العالية لأنه يلبي حاجة طفل واحد اليوم، وهذا شعور إنساني مفهوم. لكن على المدى الأطول، لو جُمعت الموارد التي تُنفق لتوفير طرف أو اثنين من الخارج ووُجّهت نحو تطوير محلي وتصاميم مفتوحة، فقد تفتح الباب لاحقاً لمساعدة ثلاثة أطفال أو أكثر بكلفة أقل.',
    missionP3: 'نقولها بلا مواربة: ما أنجزناه هنا لم يعالج المشكلة، ولا حتى جزءاً يسيراً منها. تحويل نموذج رقمي إلى يد آمنة وملموسة في اليمن يحتاج ورشاً وأدوات وتجارب شاقة لا تتوفر بسهولة اليوم. هذا العمل هو لمحة أولى وأقصى ما قدرنا عليه ونحن طلاب؛ أبقينا ملفاته مفتوحة، وبعد التخرج نطمح لمواصلة العمل عليه وتطويره حتى يصبح حلاً محلياً عملياً في متناول المحتاجين.',
    realityTitle: 'السياق والحدود الحالية',
    r1Title: 'فجوة الوصول عالمياً',
    r1Desc: 'تشير تقارير منظمة الصحة العالمية واللجنة الدولية للصليب الأحمر باستمرار إلى أن الأسعار التجارية وغياب الصيانة المحلية يحرمان أغلب المحتاجين في مناطق النزاع من الأطراف المساعدة.',
    r2Title: 'وحدتان رقميتان مستقلتان',
    r2Desc: 'يعمل نموذج التصنيف في بايثون ودائرة المحركات في Wokwi حالياً وتُختبر كل منهما على حدة؛ وربطهما على عتاد فعلي هو محور المرحلة القادمة.',
    r3Title: 'لماذا المصدر المفتوح والطباعة 3D؟',
    r3Desc: 'الاعتماد على هياكل قابلة للطباعة وقطع إلكترونية متداولة يقلص الكلفة الاحتكارية ويجعل التجميع والصيانة محلياً أكثر واقعية.',
    impactNote: '<strong>أساس مفتوح:</strong> جميع الأكواد والرسوم والدوائر والتصاميم متاحة بوضوح ليواصل عليها الطلبة والورش والداعمون.',
    st1: 'الخطوة الأولى', p1Title: 'قراءة إشارات العضلات', p1Desc: 'تلتقط الحساسات السطحية نشاطاً كهربائياً دقيقاً من عضلات الساعد عبر 8 قنوات و8 لحظات زمنية لتكوين 64 قيمة رقمية لكل عينة.',
    st2: 'الخطوة الثانية', p2Title: 'تصنيف الحركة بالذكاء', p2Desc: 'يصنّف نموذج HistGradientBoosting أربع حركات لليد بدقة اختبار 96.02% على 2,336 عينة مسجلة لم تُستخدم في التدريب.',
    st3: 'الخطوة الثالثة', p3Title: 'تحريك الأصابع الخمسة', p3Desc: 'يحوّل المتحكم كل حركة إلى زوايا بين 0 و90 درجة لتحريك خمسة أصابع مستقلة داخل هيكل مطبوع ثلاثياً.',
    idx03: '03 · مختبر الذكاء الاصطناعي',
    aiTitle: 'تصنيف إشارات العضلات',
    aiSub: 'دُرّب النموذج واختُبر على 11,678 عينة مسجلة من عضلات الساعد لأربع حركات عبر خطوات معالجة موحدة.',
    labTitle: 'عرض توضيحي لمخرجات النموذج',
    labSub: 'تمثيل توضيحي يعرض قيمة F1 المسجلة لكل حركة ونمط الإشارة وزوايا الأصابع المقابلة.',
    g0: 'قبضة كاملة', g1: 'إصبعان', g2: 'فتح اليد', g3: 'إمساك خفيف',
    waveTitle: 'موجة توضيحية لإشارة العضلة', predLabel: 'الحركة المصنّفة',
    fThumb: 'الإبهام', fIndex: 'السبابة', fMiddle: 'الوسطى', fRing: 'البنصر', fPinky: 'الخنصر',
    ch1Title: 'مقارنة الخوارزميات', ch1Desc: 'سجّل HistGradientBoosting دقة 96.02% متقدماً على Extra Trees (94.61%) وRandom Forest (92.29%).',
    ch2Title: 'مصفوفة الالتباس', ch2Desc: 'تقييم على 2,336 عينة اختبار غير مرئية يُظهر تقارباً واضحاً في الدقة عبر الحركات الأربع.',
    ch3Title: 'أنماط إشارات العضلات الخام', ch3Desc: 'تباين السعات الكهربائية عبر القنوات الثماني يتيح فصلاً عملياً بين الحركات المسجلة.',
    idx04: '04 · المحاكاة والتصميم ثلاثي الأبعاد',
    mechaTitle: 'الدائرة الحية والهيكل الميكانيكي',
    mechaSub: 'اختبر دائرة التحكم بخمسة محركات مباشرة في الأسفل، واستعرض المجسم ثلاثي الأبعاد في Onshape.',
    wokwiTitle: 'دائرة التحكم الحية بخمسة محركات', badgeLive: 'محاكاة حية',
    wokwiHint: 'اضغط التشغيل، واستخدم الزرين الأخضرين لفتح وإغلاق اليد، أو اكتب 1 إلى 5 أو o أو c في الشريط السفلي.',
    btnOpenWokwi: 'فتح بشاشة كاملة ↗',
    cadTitle: 'مجسم اليد والساعد ثلاثي الأبعاد', badge3d: 'تصميم ثلاثي الأبعاد',
    sp1: 'منصة التصميم', sp2: 'القنوات النشطة', sp2v: '5 أصابع مستقلة', sp3: 'منافذ التحكم', sp4: 'نمط الوصول', sp4v: 'للعرض العام فقط',
    btnOpenCAD: 'استعراض المجسم في Onshape ↗',
    idx05: '05 · المسار المستقبلي والفريق',
    teamTitle: 'ما أنجزناه وما نطمح إليه',
    teamSub: 'أدوار واضحة وملفات مفتوحة ومسار واقعي من نموذج طلابي رقمي إلى تطوير مادي أوسع.',
    ph1Tag: 'المرحلة 01 · مكتملة', ph1Title: 'النموذج الرقمي والذكاء الاصطناعي', ph1Desc: 'تدريب النموذج على البيانات المسجلة بدقة اختبار 96.02%، والتحقق من دائرة الخمسة أصابع، وإنجاز المجسم ثلاثي الأبعاد.',
    ph2Tag: 'المرحلة 02 · القادمة', ph2Title: 'الطباعة المحلية ومعايرة الحساسات', ph2Desc: 'طباعة الهيكل محلياً ودمج محركات اقتصادية وعدد أقل من الحساسات السطحية مع إعادة التدريب للاستجابة الفعلية.',
    ph3Tag: 'المرحلة 03 · بعد التخرج', ph3Title: 'تطوير محلي مستدام', ph3Desc: 'تكريس جهد هندسي أعمق بعد التخرج بالشراكة مع الورش المحلية والداعمين لتحسين المتانة والوصول للأسر المحتاجة.',
    omarName: 'عمر سعيد محمد علي راجح',
    omarRole: 'نموذج الذكاء الاصطناعي وتحليل البيانات ومنصة الويب',
    omarBio: 'بنى خط معالجة إشارات العضلات، وقارن ثلاث خوارزميات للوصول إلى دقة اختبار 96.02%، وولّد رسوم التقييم، وصمم وطوّر هذه المنصة التفاعلية.',
    ot1: 'نماذج الذكاء', ot2: 'تحليل الإشارات', ot3: 'تطوير الويب',
    abdName: 'عبد الله عبد الكريم عبد الله ناجي',
    abdRole: 'التصميم الميكانيكي 3D ودائرة التحكم',
    abdBio: 'صمّم دائرة التحكم بخمس قنوات وبرمجتها في Wokwi، وهندس نموذج اليد والساعد القابل للطباعة ثلاثية الأبعاد في Onshape.',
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
