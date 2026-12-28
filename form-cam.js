/* On-device camera form mode. Pose stays in the browser: no video is uploaded or stored. */
(function () {
  'use strict';

  const VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
  const HIS = !window.GYM_PROFILE;

  const CSS = `
#formcam{position:fixed;inset:0;z-index:25;background:#f4f9fd;display:flex;flex-direction:column;padding:calc(10px + env(safe-area-inset-top)) 12px calc(12px + env(safe-area-inset-bottom))}
#formcam .fc-top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
#formcam .fc-name{font-size:18px;font-weight:800;line-height:1.2}
#formcam .fc-time{font-variant-numeric:tabular-nums;font-size:28px;font-weight:800;color:#0369a1}
#formcam .fc-place{margin:6px 0;padding:8px 10px;border-radius:12px;background:#e8f3fb;color:#0c4a6e;font-size:14px;font-weight:600}
#formcam .fc-stage{position:relative;flex:1;min-height:180px;border-radius:16px;overflow:hidden;background:#0c2d48}
#formcam video{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
#formcam canvas{display:block;width:100%;height:100%;object-fit:cover}
#formcam .fc-rep{position:absolute;left:10px;top:10px;background:rgba(255,255,255,.92);color:#0c2d48;border-radius:14px;padding:6px 12px;font-weight:800;font-size:22px}
#formcam .fc-rep small{display:block;font-size:11px;font-weight:700;color:#4f6273;letter-spacing:.04em;text-transform:uppercase}
#formcam .fc-cue{position:absolute;left:10px;right:10px;bottom:10px;background:rgba(3,105,161,.92);color:#fff;border-radius:14px;padding:10px 12px;font-weight:800;font-size:18px;text-align:center;min-height:44px}
#formcam .fc-cue.ok{background:rgba(14,165,233,.92)}
#formcam .fc-status{margin:8px 0 0;font-size:13px;color:#4f6273}
#formcam .fc-acts{display:flex;gap:8px;margin-top:8px}
#formcam .fc-acts button{flex:1;min-height:48px;font-weight:700;padding:10px 8px;font-size:15px}
#formcam .fc-acts .pri{flex:1.4}
.cambtn{display:block;width:100%;margin-top:8px;min-height:48px;font-size:16px;font-weight:800;background:#e6effc;color:#1d4ed8;border-radius:14px}
.camnote{margin-top:6px;font-size:13px;color:#4f6273}
`;

  const L = {
    nose: 0, lEar: 7, rEar: 8, lSho: 11, rSho: 12, lElb: 13, rElb: 14, lWri: 15, rWri: 16,
    lHip: 23, rHip: 24, lKnee: 25, rKnee: 26, lAnk: 27, rAnk: 28, lHeel: 29, rHeel: 30, lToe: 31, rToe: 32
  };

  const PATTERNS = {
    squat: { view: 'front', place: 'Prop the phone in front of you, about hip height, so both feet, knees, hips and shoulders are in frame.', ids: ['db-goblet-squat', 'kb-goblet-squat', 'db-sumo-squat'] },
    lunge: { view: 'side', place: 'Prop the phone to your side, about hip height, so the front and back legs stay in frame.', ids: ['db-bulgarian', 'db-reverse-lunge', 'db-walking-lunge', 'db-lateral-lunge', 'db-step-up'] },
    hinge: { view: 'side', place: 'Prop the phone to your side, about hip height, so head, hips, knees and the weights stay in frame.', ids: ['db-rdl', 'db-sl-rdl'] },
    press: { view: 'front', place: 'Prop the phone in front of you, chest height, so both arms and shoulders stay in frame.', ids: ['db-shoulder-press', 'db-arnold-press', 'half-kneel-db-press', 'db-bench', 'db-incline-press', 'close-grip-db-press'] },
    row: { view: 'side', place: 'Prop the phone to your side, about hip height, so your back, hips and pulling arm stay in frame.', ids: ['db-row', 'db-chest-supported-row'] },
    pushup: { view: 'side', place: 'Set the phone on the floor to your side, a couple of feet away, so head, hips and feet stay in frame.', ids: ['pushup', 'diamond-pushup', 'incline-pushup', 'decline-pushup', 'bosu-pushup'] },
    bridge: { view: 'side', place: 'Prop the phone to your side, about hip height, so shoulders, hips and knees stay in frame.', ids: ['db-hip-thrust', 'sl-hip-thrust'] },
    plank: { view: 'side', place: 'Set the phone on the floor to your side, a couple of feet away, so shoulders, hips and feet stay in a straight line on screen.', ids: ['plank', 'high-plank', 'bulldog-plank', 'bosu-plank'] }
  };

  const ID_PATTERN = {};
  Object.keys(PATTERNS).forEach(p => PATTERNS[p].ids.forEach(id => { ID_PATTERN[id] = p; }));

  const UNRELIABLE_EQ = ['cables', 'smith', 'lat bar', 'V-handle', 'D-handles', 'tricep rope', 'straight bar', 'pulldown seat'];

  function classify(ex) {
    if (!ex) return { ok: false, reason: 'No exercise' };
    const eq = ex.equipment || [];
    if (eq.some(q => UNRELIABLE_EQ.includes(q))) {
      return { ok: false, unreliable: true, reason: 'Camera tracking is not reliable for cables, machines or Smith work. Log this set by hand.' };
    }
    const pattern = ID_PATTERN[ex.id];
    if (!pattern) {
      return { ok: false, reason: 'Camera form mode is offered for squats, lunges, hinges, presses, rows, push-ups, bridges and planks.' };
    }
    const spec = PATTERNS[pattern];
    return { ok: true, pattern, view: spec.view, place: spec.place, hold: pattern === 'plank' };
  }

  function injectCss() {
    if (document.getElementById('formcam-css')) return;
    const s = document.createElement('style'); s.id = 'formcam-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  const pt = (lm, i) => lm && lm[i] ? lm[i] : null;
  const vis = p => p && (p.visibility == null || p.visibility > 0.45);
  function mid(a, b) {
    if (!vis(a) && !vis(b)) return null;
    if (!vis(a)) return b; if (!vis(b)) return a;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: ((a.z || 0) + (b.z || 0)) / 2, visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1) };
  }
  function ang(a, b, c) {
    if (!vis(a) || !vis(b) || !vis(c)) return null;
    const abx = a.x - b.x, aby = a.y - b.y, cbx = c.x - b.x, cby = c.y - b.y;
    const dab = Math.hypot(abx, aby), dcb = Math.hypot(cbx, cby);
    if (dab < 1e-4 || dcb < 1e-4) return null;
    let cos = (abx * cbx + aby * cby) / (dab * dcb);
    cos = Math.max(-1, Math.min(1, cos));
    return Math.acos(cos) * 180 / Math.PI;
  }
  function dist(a, b) { return vis(a) && vis(b) ? Math.hypot(a.x - b.x, a.y - b.y) : null; }

  function body(lm) {
    const g = i => pt(lm, i);
    return {
      nose: g(L.nose), lEar: g(L.lEar), rEar: g(L.rEar),
      lSho: g(L.lSho), rSho: g(L.rSho), lElb: g(L.lElb), rElb: g(L.rElb), lWri: g(L.lWri), rWri: g(L.rWri),
      lHip: g(L.lHip), rHip: g(L.rHip), lKnee: g(L.lKnee), rKnee: g(L.rKnee), lAnk: g(L.lAnk), rAnk: g(L.rAnk),
      lToe: g(L.lToe), rToe: g(L.rToe),
      sho: mid(g(L.lSho), g(L.rSho)), hip: mid(g(L.lHip), g(L.rHip)), knee: mid(g(L.lKnee), g(L.rKnee)), ank: mid(g(L.lAnk), g(L.rAnk)),
      elb: mid(g(L.lElb), g(L.rElb)), wri: mid(g(L.lWri), g(L.rWri))
    };
  }

  function kneeAngle(b) {
    const l = ang(b.lHip, b.lKnee, b.lAnk), r = ang(b.rHip, b.rKnee, b.rAnk);
    if (l == null) return r; if (r == null) return l; return (l + r) / 2;
  }
  function elbowAngle(b) {
    const l = ang(b.lSho, b.lElb, b.lWri), r = ang(b.rSho, b.rElb, b.rWri);
    if (l == null) return r; if (r == null) return l; return Math.min(l, r);
  }
  function hipAngle(b) { return ang(b.sho, b.hip, b.knee); }
  function torsoLean(b) {
    if (!vis(b.sho) || !vis(b.hip)) return null;
    return Math.atan2(b.sho.x - b.hip.x, b.hip.y - b.sho.y) * 180 / Math.PI;
  }

  function createTracker(pattern) {
    return { pattern, phase: 'up', reps: 0, holdMs: 0, lastT: 0, downSince: 0, seen: false };
  }

  function metric(pattern, b) {
    if (pattern === 'squat' || pattern === 'lunge') return kneeAngle(b);
    if (pattern === 'hinge' || pattern === 'bridge') return hipAngle(b);
    if (pattern === 'press' || pattern === 'row' || pattern === 'pushup') return elbowAngle(b);
    if (pattern === 'plank') return ang(b.sho, b.hip, b.ank);
    return null;
  }

  function thresholds(pattern) {
    if (pattern === 'squat') return { down: 115, up: 155 };
    if (pattern === 'lunge') return { down: 120, up: 155 };
    if (pattern === 'hinge') return { down: 125, up: 160, invert: true };
    if (pattern === 'bridge') return { down: 140, up: 165 };
    if (pattern === 'press') return { down: 100, up: 150 };
    if (pattern === 'row') return { down: 90, up: 145, invert: true };
    if (pattern === 'pushup') return { down: 105, up: 150 };
    return { down: 0, up: 0 };
  }

  function updateReps(tr, b, now) {
    const m = metric(tr.pattern, b);
    if (tr.pattern === 'plank') {
      const straight = m != null && m > 150;
      if (straight) {
        if (tr.lastT) tr.holdMs += Math.min(250, now - tr.lastT);
        tr.seen = true;
      }
      tr.lastT = now;
      return tr;
    }
    if (m == null) { tr.lastT = now; return tr; }
    const th = thresholds(tr.pattern);
    const goingDown = th.invert ? m < th.down : m < th.down;
    const backUp = th.invert ? m > th.up : m > th.up;
    if (tr.phase === 'up' && goingDown) { tr.phase = 'down'; tr.downSince = now; }
    else if (tr.phase === 'down' && backUp && now - tr.downSince > 280) { tr.phase = 'up'; tr.reps += 1; }
    tr.lastT = now; tr.seen = true;
    return tr;
  }

  function cuesForPose(pattern, b, view) {
    const cues = [];
    const lean = torsoLean(b);
    const kAng = kneeAngle(b);
    const hAng = hipAngle(b);
    const eL = ang(b.lSho, b.lElb, b.lWri), eR = ang(b.rSho, b.rElb, b.rWri);

    const backRound = () => {
      if (!vis(b.sho) || !vis(b.hip) || !vis(b.nose)) return false;
      const midY = (b.sho.y + b.hip.y) / 2;
      return b.nose.y > midY + 0.04 && Math.abs(lean || 0) > 18;
    };
    const lumbarExtend = () => hAng != null && hAng > 188;

    if (pattern === 'squat') {
      if (vis(b.lKnee) && vis(b.rKnee) && vis(b.lAnk) && vis(b.rAnk)) {
        const kneeW = Math.abs(b.lKnee.x - b.rKnee.x), ankW = Math.abs(b.lAnk.x - b.rAnk.x);
        if (ankW > 0.04 && kneeW < ankW * 0.82) cues.push(HIS ? 'knees out' : 'knees out');
      }
      if (lean != null && lean > 28) cues.push('chest up');
      if (kAng != null && kAng < 70) cues.push(HIS ? 'don\'t sink past a comfortable depth' : 'control the depth');
      if (vis(b.lKnee) && vis(b.lToe) && b.lKnee.y > 0 && Math.abs(b.lKnee.x - b.lToe.x) > 0.08 && b.lKnee.x < b.lToe.x - 0.02) cues.push('knees over mid-foot');
      if (HIS && backRound()) cues.push('keep back flat');
    }
    if (pattern === 'lunge') {
      if (lean != null && Math.abs(lean) > 22) cues.push('chest up');
      const front = (vis(b.lKnee) && vis(b.rKnee)) ? (b.lKnee.y > b.rKnee.y ? 'l' : 'r') : 'l';
      const knee = front === 'l' ? b.lKnee : b.rKnee, toe = front === 'l' ? b.lToe : b.rToe, ank = front === 'l' ? b.lAnk : b.rAnk;
      if (vis(knee) && vis(toe) && Math.abs(knee.x - toe.x) > 0.09) cues.push(HIS ? 'don\'t let the knee travel past the toes' : 'front knee over the foot');
      if (vis(b.lKnee) && vis(b.rKnee) && vis(b.lAnk) && vis(b.rAnk)) {
        const cave = Math.abs(b.lKnee.x - b.rKnee.x) < Math.abs(b.lAnk.x - b.rAnk.x) * 0.55;
        if (cave) cues.push('knees out');
      }
      if (HIS && backRound()) cues.push('keep back flat');
    }
    if (pattern === 'hinge') {
      if (hAng != null && hAng > 155 && kAng != null && kAng < 140) cues.push('hips back');
      if (HIS && (backRound() || (hAng != null && lean != null && Math.abs(lean) > 55 && b.sho && b.hip && b.sho.y > b.hip.y - 0.02))) cues.push('keep back flat');
      if (kAng != null && kAng < 125) cues.push('soft knees, hinge at the hips');
      if (HIS && lumbarExtend()) cues.push('don\'t overextend the low back');
    }
    if (pattern === 'press') {
      const flare = (e, sho, elb, hip) => e != null && vis(sho) && vis(elb) && vis(hip) && Math.abs(elb.x - sho.x) > Math.abs(hip.x - sho.x) * 1.15 && e < 100;
      if (flare(eL, b.lSho, b.lElb, b.lHip) || flare(eR, b.rSho, b.rElb, b.rHip)) cues.push(HIS ? 'don\'t flare elbows' : 'elbows under the wrists');
      if (HIS && ((eL != null && eL > 172) || (eR != null && eR > 172))) cues.push('stop short of a hard lockout');
      if (vis(b.lWri) && vis(b.lElb) && Math.abs(b.lWri.x - b.lElb.x) > 0.08) cues.push('wrists stacked');
      if (HIS && lumbarExtend()) cues.push('ribs down, don\'t overextend');
    }
    if (pattern === 'row') {
      if (HIS && backRound()) cues.push('keep back flat');
      if (lean != null && Math.abs(lean) < 12 && pattern === 'row') cues.push('hips back, chest quiet');
      if (HIS && ((eL != null && eL < 35) || (eR != null && eR < 35))) cues.push('don\'t snap the elbow');
      if (vis(b.sho) && vis(b.lEar) && Math.abs(b.sho.y - b.lEar.y) < 0.03) cues.push('shoulders down');
    }
    if (pattern === 'pushup') {
      const line = ang(b.sho, b.hip, b.ank);
      if (line != null && line < 155) cues.push(b.hip && b.sho && b.hip.y > b.sho.y + 0.03 ? 'don\'t sag the hips' : 'keep a straight line');
      if (HIS && line != null && b.hip && b.sho && b.hip.y + 0.04 < Math.min(b.sho.y, (b.ank && b.ank.y) || b.sho.y)) cues.push('don\'t pike the hips');
      const flare = (elb, sho) => vis(elb) && vis(sho) && Math.abs(elb.x - sho.x) > 0.12;
      if (flare(b.lElb, b.lSho) || flare(b.rElb, b.rSho)) cues.push('don\'t flare elbows');
      if (HIS && lumbarExtend()) cues.push('keep back flat');
    }
    if (pattern === 'bridge') {
      if (HIS && lumbarExtend()) cues.push('ribs down, don\'t overextend');
      if (hAng != null && hAng < 150) cues.push('drive the hips up');
      if (vis(b.lKnee) && vis(b.rKnee) && vis(b.lAnk) && vis(b.rAnk) && Math.abs(b.lKnee.x - b.rKnee.x) < Math.abs(b.lAnk.x - b.rAnk.x) * 0.75) cues.push('knees out');
    }
    if (pattern === 'plank') {
      const line = ang(b.sho, b.hip, b.ank);
      if (b.hip && b.sho && b.ank && b.hip.y > ((b.sho.y + b.ank.y) / 2) + 0.035) cues.push(HIS ? 'don\'t sag the hips, keep back flat' : 'don\'t sag the hips');
      else if (b.hip && b.sho && b.ank && b.hip.y + 0.04 < ((b.sho.y + b.ank.y) / 2)) cues.push('lower the hips, long line');
      if (HIS && line != null && line > 188) cues.push('don\'t overextend the low back');
    }
    return cues;
  }

  let landmarker = null, loading = null;
  async function loadModel() {
    if (landmarker) return landmarker;
    if (loading) return loading;
    loading = (async () => {
      const mod = await import(VISION + '/vision_bundle.mjs');
      const files = await mod.FilesetResolver.forVisionTasks(VISION + '/wasm');
      landmarker = await mod.PoseLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'GPU' },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5
      });
      return landmarker;
    })().catch(async err => {
      try {
        const mod = await import(VISION + '/vision_bundle.mjs');
        const files = await mod.FilesetResolver.forVisionTasks(VISION + '/wasm');
        landmarker = await mod.PoseLandmarker.createFromOptions(files, {
          baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numPoses: 1
        });
        return landmarker;
      } catch (e2) {
        loading = null;
        throw e2 || err;
      }
    });
    return loading;
  }

  const state = {
    open: false, facing: 'environment', stream: null, raf: 0, lastInfer: 0, lastCueAt: 0, lastCue: '',
    tracker: null, ex: null, info: null, hooks: null, video: null, canvas: null, cueEl: null, repEl: null, timeEl: null
  };

  function stopStream() {
    if (state.stream) { state.stream.getTracks().forEach(t => t.stop()); state.stream = null; }
    if (state.video) { try { state.video.pause(); state.video.srcObject = null; } catch (e) {} }
  }

  async function startStream() {
    stopStream();
    const tryGet = facing => navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
    });
    try { state.stream = await tryGet(state.facing); }
    catch (e) { state.facing = state.facing === 'environment' ? 'user' : 'environment'; state.stream = await tryGet(state.facing); }
    const v = state.video;
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.muted = true; v.playsInline = true;
    v.srcObject = state.stream;
    await v.play();
  }

  function draw(lm) {
    const c = state.canvas, v = state.video; if (!c || !v) return;
    const w = c.width = v.videoWidth || 640, h = c.height = v.videoHeight || 480;
    const ctx = c.getContext('2d');
    ctx.save();
    if (state.facing === 'user') { ctx.translate(w, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0, w, h);
    if (lm) {
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3; ctx.fillStyle = '#0ea5e9';
      const bones = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
      bones.forEach(([a, b]) => {
        if (!vis(lm[a]) || !vis(lm[b])) return;
        ctx.beginPath(); ctx.moveTo(lm[a].x * w, lm[a].y * h); ctx.lineTo(lm[b].x * w, lm[b].y * h); ctx.stroke();
      });
      lm.forEach(p => { if (!vis(p)) return; ctx.beginPath(); ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2); ctx.fill(); });
    }
    ctx.restore();
  }

  function setCue(text, ok) {
    if (state.cueEl) { state.cueEl.textContent = text || (ok ? 'Looking good' : 'Find your full body in frame'); state.cueEl.classList.toggle('ok', !!ok && !text); }
  }

  function speakCue(text) {
    if (!text || !state.hooks || !state.hooks.say) return;
    const now = Date.now();
    if (text === state.lastCue && now - state.lastCueAt < 6000) return;
    if (now - state.lastCueAt < 3500) return;
    if (state.hooks.speechBusy && state.hooks.speechBusy()) return;
    state.lastCue = text; state.lastCueAt = now;
    state.hooks.say(text, { prio: 'low' });
  }

  function loop(ts) {
    if (!state.open) return;
    state.raf = requestAnimationFrame(loop);
    if (state.hooks && state.hooks.paused && state.hooks.paused()) return;
    if (!state.video || state.video.readyState < 2) return;
    if (ts - state.lastInfer < 80) { draw(state._lm); return; }
    state.lastInfer = ts;
    let lm = null;
    try {
      const res = landmarker && landmarker.detectForVideo(state.video, performance.now());
      lm = res && res.landmarks && res.landmarks[0];
    } catch (e) {}
    state._lm = lm;
    draw(lm);
    if (!lm) { setCue('Step back so your whole body is in frame'); return; }
    const b = body(lm);
    updateReps(state.tracker, b, Date.now());
    if (state.repEl) {
      if (state.info.hold) state.repEl.innerHTML = `<small>Hold</small>${Math.floor(state.tracker.holdMs / 1000)}s`;
      else state.repEl.innerHTML = `<small>Reps</small>${state.tracker.reps}`;
    }
    const cues = cuesForPose(state.info.pattern, b, state.info.view);
    const cue = cues[0] || '';
    setCue(cue, !cue);
    if (cue) speakCue(cue);
    if (state.hooks && state.hooks.onCount) state.hooks.onCount(state.info.hold ? Math.floor(state.tracker.holdMs / 1000) : state.tracker.reps, state.info.hold);
  }

  function close() {
    state.open = false;
    cancelAnimationFrame(state.raf);
    stopStream();
    const el = document.getElementById('formcam'); if (el) el.remove();
    if (state.hooks && state.hooks.onClose) state.hooks.onClose(state.tracker ? (state.info && state.info.hold ? Math.floor(state.tracker.holdMs / 1000) : state.tracker.reps) : 0);
  }

  async function open(ex, hooks) {
    injectCss();
    const info = classify(ex);
    if (!info.ok) return info;
    close();
    state.open = true; state.ex = ex; state.info = info; state.hooks = hooks || {}; state.tracker = createTracker(info.pattern);
    state.facing = info.view === 'front' ? 'user' : 'environment';
    const ov = document.createElement('div'); ov.id = 'formcam';
    ov.innerHTML = `<div class="fc-top"><div><div class="mut">Camera form · on this phone only</div><div class="fc-name">${ex.name}</div></div><div class="fc-time" id="fcTime">--</div></div>
      <div class="fc-place">${info.place} ${info.view === 'front' ? 'Front view.' : 'Side view.'} No video is saved or uploaded.</div>
      <div class="fc-stage"><video id="fcVid" playsinline muted></video><canvas id="fcCanvas"></canvas>
        <div class="fc-rep" id="fcRep"><small>${info.hold ? 'Hold' : 'Reps'}</small>0</div>
        <div class="fc-cue" id="fcCue">Starting camera…</div></div>
      <div class="fc-status" id="fcStatus">Loading on-device pose model…</div>
      <div class="fc-acts"><button type="button" id="fcFlip">Flip camera</button><button type="button" class="pri" id="fcUse">${info.hold ? 'Use hold' : 'Use reps'}</button><button type="button" id="fcClose">Close</button></div>`;
    document.body.appendChild(ov);
    state.video = ov.querySelector('#fcVid'); state.canvas = ov.querySelector('#fcCanvas');
    state.cueEl = ov.querySelector('#fcCue'); state.repEl = ov.querySelector('#fcRep'); state.timeEl = ov.querySelector('#fcTime');
    ov.querySelector('#fcClose').onclick = close;
    ov.querySelector('#fcFlip').onclick = async () => {
      state.facing = state.facing === 'environment' ? 'user' : 'environment';
      try { await startStream(); ov.querySelector('#fcStatus').textContent = (state.facing === 'user' ? 'Front camera' : 'Back camera') + ' · tracking on this phone'; }
      catch (e) { ov.querySelector('#fcStatus').textContent = 'Could not switch camera.'; }
    };
    ov.querySelector('#fcUse').onclick = () => {
      const n = info.hold ? Math.floor(state.tracker.holdMs / 1000) : state.tracker.reps;
      if (hooks && hooks.onUse) hooks.onUse(n, info.hold);
      close();
    };
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('Camera is not available in this browser.');
      await startStream();
      await loadModel();
      ov.querySelector('#fcStatus').textContent = 'Tracking on this phone · timer keeps running';
      setCue('', true);
      state.raf = requestAnimationFrame(loop);
    } catch (e) {
      const msg = (e && e.name === 'NotAllowedError') ? 'Camera permission was denied. Allow camera for this Home Screen app, then try again.' : (e && e.message) || 'Could not start the camera.';
      ov.querySelector('#fcStatus').textContent = msg;
      setCue(msg);
    }
    return info;
  }

  function tick(leftText) { if (state.timeEl && leftText != null) state.timeEl.textContent = leftText; }
  function isOpen() { return state.open; }
  function currentCount() { return state.tracker ? (state.info && state.info.hold ? Math.floor(state.tracker.holdMs / 1000) : state.tracker.reps) : 0; }

  injectCss();
  window.FormCam = { classify, open, close, tick, isOpen, currentCount, cuesForPose, updateReps, createTracker, body, PATTERNS, analyzeLandmarks: (lm, pattern) => cuesForPose(pattern, body(lm), PATTERNS[pattern] && PATTERNS[pattern].view) };
})();
