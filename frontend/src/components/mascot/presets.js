// GSAP animation presets for <PlantMascot />.
// Uses smooth continuous transitions (no reset/clearProps snap between moods) and compact 15-25px motion.
import gsap from 'gsap';

// Exact SVG user-space pivot coordinates derived from /mascot/parts/rig.json (640x700 viewBox)
export const RIG_PIVOTS = {
  stemBase: '322 345',
  leftShoulder: '216 440',
  rightShoulder: '408 446',
  leftFoot: '260 659',
  rightFoot: '363 667',
  leftEye: '238.2 442.5',
  rightEye: '331.6 459.1',
  torso: '320 530',
  shadow: '312 664',
};

function smoothToIdle(refs) {
  const master = gsap.timeline();

  // Phase 1 (0 -> 0.34s): Smoothly ease from whatever pose we're currently in back to neutral idle stance
  master
    .to(
      refs.torsoGroup.current,
      { x: 0, y: 0, rotation: 0, duration: 0.34, ease: 'power2.out', svgOrigin: RIG_PIVOTS.torso },
      0,
    )
    .to(
      refs.leftArm.current,
      { x: 0, y: 0, rotation: 0, duration: 0.34, ease: 'power2.out', svgOrigin: RIG_PIVOTS.leftShoulder },
      0,
    )
    .to(
      refs.rightArm.current,
      { x: 0, y: 0, rotation: 0, duration: 0.34, ease: 'power2.out', svgOrigin: RIG_PIVOTS.rightShoulder },
      0,
    )
    .to(
      refs.leftLeg.current,
      { scaleY: 1, rotation: 0, duration: 0.34, ease: 'power2.out', svgOrigin: RIG_PIVOTS.leftFoot },
      0,
    )
    .to(
      refs.rightLeg.current,
      { scaleY: 1, rotation: 0, duration: 0.34, ease: 'power2.out', svgOrigin: RIG_PIVOTS.rightFoot },
      0,
    )
    .to(
      refs.leaves.current,
      { rotation: -4.5, duration: 0.34, ease: 'sine.inOut', svgOrigin: RIG_PIVOTS.stemBase },
      0,
    )
    .to(
      refs.leftEye.current,
      { scaleX: 1, scaleY: 1, duration: 0.25, ease: 'power2.out', svgOrigin: RIG_PIVOTS.leftEye },
      0,
    )
    .to(
      refs.rightEye.current,
      { scaleX: 1, scaleY: 1, duration: 0.25, ease: 'power2.out', svgOrigin: RIG_PIVOTS.rightEye },
      0,
    )
    .to(refs.shadow.current, { scaleX: 1, opacity: 1, duration: 0.34, svgOrigin: RIG_PIVOTS.shadow }, 0)
    .to([refs.dash1.current, refs.dash2.current], { opacity: 0.78, duration: 0.25 }, 0)
    .to(refs.dash3.current, { opacity: 0, duration: 0.2 }, 0);

  // Phase 2: Seamless 5-second idle loop
  const loop = gsap.timeline({ repeat: -1 });

  // 1. Leaf airflow (-4.5deg -> +6deg -> -5deg -> +4.5deg -> -4.5deg)
  const leafLoop = gsap.timeline({ defaults: { ease: 'sine.inOut', svgOrigin: RIG_PIVOTS.stemBase } });
  leafLoop
    .to(refs.leaves.current, { rotation: 6, duration: 1.35 })
    .to(refs.leaves.current, { rotation: -5, duration: 1.3 })
    .to(refs.leaves.current, { rotation: 4.5, duration: 1.2 })
    .to(refs.leaves.current, { rotation: -4.5, duration: 1.15 });
  loop.add(leafLoop, 0);

  // 2. Gentle hand motion (~15-22px travel, zero shoulder gap)
  const leftArmLoop = gsap.timeline({ defaults: { ease: 'sine.inOut', svgOrigin: RIG_PIVOTS.leftShoulder } });
  leftArmLoop
    .to(refs.leftArm.current, { rotation: 5, duration: 2.5 })
    .to(refs.leftArm.current, { rotation: 0, duration: 2.5 });
  loop.add(leftArmLoop, 0);

  const rightArmLoop = gsap.timeline({ defaults: { ease: 'sine.inOut', svgOrigin: RIG_PIVOTS.rightShoulder } });
  rightArmLoop
    .to(refs.rightArm.current, { rotation: -4, duration: 1.95 })
    .to(refs.rightArm.current, { rotation: -13, duration: 0.48, ease: 'power1.out' })
    .to(refs.rightArm.current, { rotation: -7, duration: 0.34 })
    .to(refs.rightArm.current, { rotation: -14, duration: 0.34 })
    .to(refs.rightArm.current, { rotation: 0, duration: 0.74, ease: 'power1.inOut' })
    .to(refs.rightArm.current, { rotation: 0, duration: 1.15 });
  loop.add(rightArmLoop, 0);

  // 3. Standing weight shift (feet planted at ankle pivots, legs extended behind cube so zero gap)
  const weightShift = gsap.timeline({ defaults: { ease: 'sine.inOut' } });
  weightShift
    .to(refs.torsoGroup.current, { x: -3.5, y: 1.2, rotation: -1.0, duration: 1.25, svgOrigin: RIG_PIVOTS.torso }, 0)
    .to(refs.leftLeg.current, { rotation: -2.2, duration: 1.25, svgOrigin: RIG_PIVOTS.leftFoot }, 0)
    .to(refs.rightLeg.current, { rotation: -2.4, duration: 1.25, svgOrigin: RIG_PIVOTS.rightFoot }, 0)
    .to(refs.torsoGroup.current, { x: 3.5, y: 0.8, rotation: 1.0, duration: 2.5, svgOrigin: RIG_PIVOTS.torso }, 1.25)
    .to(refs.leftLeg.current, { rotation: 2.4, duration: 2.5, svgOrigin: RIG_PIVOTS.leftFoot }, 1.25)
    .to(refs.rightLeg.current, { rotation: 2.2, duration: 2.5, svgOrigin: RIG_PIVOTS.rightFoot }, 1.25)
    .to(refs.torsoGroup.current, { x: 0, y: 0, rotation: 0, duration: 1.25, svgOrigin: RIG_PIVOTS.torso }, 3.75)
    .to(refs.leftLeg.current, { rotation: 0, duration: 1.25, svgOrigin: RIG_PIVOTS.leftFoot }, 3.75)
    .to(refs.rightLeg.current, { rotation: 0, duration: 1.25, svgOrigin: RIG_PIVOTS.rightFoot }, 3.75);
  loop.add(weightShift, 0);

  // 4. Natural eye blinks at ~2.0s and ~4.2s
  const addBlink = (atTime) => {
    loop
      .to(refs.leftEye.current, { scaleY: 0.08, duration: 0.06, ease: 'power1.in', svgOrigin: RIG_PIVOTS.leftEye }, atTime)
      .to(refs.rightEye.current, { scaleY: 0.08, duration: 0.06, ease: 'power1.in', svgOrigin: RIG_PIVOTS.rightEye }, atTime)
      .to(refs.leftEye.current, { scaleY: 1, duration: 0.09, ease: 'power1.out', svgOrigin: RIG_PIVOTS.leftEye }, atTime + 0.06)
      .to(refs.rightEye.current, { scaleY: 1, duration: 0.09, ease: 'power1.out', svgOrigin: RIG_PIVOTS.rightEye }, atTime + 0.06);
  };
  addBlink(2.0);
  addBlink(4.2);

  master.add(loop, 0.34);
  return master;
}

function pulseThreeLines(tl, refs) {
  const lines = [refs.dash1.current, refs.dash2.current, refs.dash3.current].filter(Boolean);
  if (!lines.length) return;
  tl.to(lines, { opacity: 0.5, duration: 0.16, ease: 'power1.out' }, 0).to(
    lines,
    {
      opacity: 1,
      duration: 0.6,
      ease: 'sine.inOut',
      repeat: -1,
      yoyo: true,
    },
    0.16,
  );
}

function buildExcited(refs) {
  const tl = gsap.timeline({ defaults: { ease: 'sine.inOut' } });

  // Cuter wider eyes
  tl.to(refs.leftEye.current, { scaleX: 1.09, scaleY: 1.09, duration: 0.24, svgOrigin: RIG_PIVOTS.leftEye }, 0);
  tl.to(refs.rightEye.current, { scaleX: 1.09, scaleY: 1.09, duration: 0.24, svgOrigin: RIG_PIVOTS.rightEye }, 0);

  // 2 head lines become 3 and pulse 0.5 -> 1 -> 0.5
  pulseThreeLines(tl, refs);

  // Both hands smoothly reach slightly left toward Recommendation / Get Started button (~18px, zero shoulder gap)
  tl.to(refs.leftArm.current, { rotation: 14, x: -2, y: -1, duration: 0.28, svgOrigin: RIG_PIVOTS.leftShoulder }, 0).to(
    refs.leftArm.current,
    { rotation: 18, duration: 0.46, repeat: -1, yoyo: true, svgOrigin: RIG_PIVOTS.leftShoulder },
    0.28,
  );

  tl.to(refs.rightArm.current, { rotation: 12, x: -2, y: 1, duration: 0.28, svgOrigin: RIG_PIVOTS.rightShoulder }, 0).to(
    refs.rightArm.current,
    { rotation: 16, duration: 0.46, repeat: -1, yoyo: true, svgOrigin: RIG_PIVOTS.rightShoulder },
    0.28,
  );

  // Smooth gentle bounce (~10px up, while legs stretch/stay tucked 26px behind cube — zero gap)
  tl.to(refs.torsoGroup.current, { y: -10, x: -3, rotation: -0.8, duration: 0.3, svgOrigin: RIG_PIVOTS.torso }, 0).to(
    refs.torsoGroup.current,
    { y: 0, duration: 0.46, repeat: -1, yoyo: true, svgOrigin: RIG_PIVOTS.torso },
    0.3,
  );

  tl.to(refs.leftLeg.current, { scaleY: 1.06, rotation: -1.8, duration: 0.3, svgOrigin: RIG_PIVOTS.leftFoot }, 0).to(
    refs.leftLeg.current,
    { scaleY: 1, duration: 0.46, repeat: -1, yoyo: true, svgOrigin: RIG_PIVOTS.leftFoot },
    0.3,
  );
  tl.to(refs.rightLeg.current, { scaleY: 1.06, rotation: -1.5, duration: 0.3, svgOrigin: RIG_PIVOTS.rightFoot }, 0).to(
    refs.rightLeg.current,
    { scaleY: 1, duration: 0.46, repeat: -1, yoyo: true, svgOrigin: RIG_PIVOTS.rightFoot },
    0.3,
  );
  tl.to(refs.shadow.current, { scaleX: 0.92, opacity: 0.76, duration: 0.3, svgOrigin: RIG_PIVOTS.shadow }, 0).to(
    refs.shadow.current,
    { scaleX: 1, opacity: 1, duration: 0.46, repeat: -1, yoyo: true, svgOrigin: RIG_PIVOTS.shadow },
    0.3,
  );

  // Joyful leaf sway
  tl.to(refs.leaves.current, { rotation: -6, duration: 0.22, svgOrigin: RIG_PIVOTS.stemBase }, 0).to(
    refs.leaves.current,
    { rotation: 7, duration: 0.42, repeat: -1, yoyo: true, svgOrigin: RIG_PIVOTS.stemBase },
    0.22,
  );

  return tl;
}

function buildAnswering(refs) {
  const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });

  // Attentive bright eyes
  tl.to(refs.leftEye.current, { scaleX: 1.08, scaleY: 1.08, duration: 0.2, svgOrigin: RIG_PIVOTS.leftEye }, 0);
  tl.to(refs.rightEye.current, { scaleX: 1.08, scaleY: 1.08, duration: 0.2, svgOrigin: RIG_PIVOTS.rightEye }, 0);

  // 2 head lines become 3 and pulse 0.5 -> 1 -> 0.5 (same as recommendation button)
  pulseThreeLines(tl, refs);

  // Subtle perk up & gentle lean
  tl.to(refs.torsoGroup.current, { y: -5, x: -3, rotation: -1.8, duration: 0.28, svgOrigin: RIG_PIVOTS.torso }, 0);
  tl.to(refs.leftLeg.current, { rotation: -1.8, scaleY: 1.03, duration: 0.28, svgOrigin: RIG_PIVOTS.leftFoot }, 0);
  tl.to(refs.rightLeg.current, { rotation: -1.8, scaleY: 1.03, duration: 0.28, svgOrigin: RIG_PIVOTS.rightFoot }, 0);
  tl.to(refs.shadow.current, { scaleX: 0.95, opacity: 0.85, duration: 0.28, svgOrigin: RIG_PIVOTS.shadow }, 0);

  // Lift one hand slightly (~20px lift, shoulder stays tucked cleanly)
  tl.to(
    refs.leftArm.current,
    { rotation: 20, x: -1, y: -3, duration: 0.3, ease: 'sine.out', svgOrigin: RIG_PIVOTS.leftShoulder },
    0,
  ).to(
    refs.leftArm.current,
    { rotation: 15, duration: 0.46, repeat: -1, yoyo: true, ease: 'sine.inOut', svgOrigin: RIG_PIVOTS.leftShoulder },
    0.3,
  );
  tl.to(refs.rightArm.current, { rotation: 4, x: -1, y: 0, duration: 0.26, svgOrigin: RIG_PIVOTS.rightShoulder }, 0);

  // Quick eager leaf nod
  tl.to(refs.leaves.current, { rotation: -9, duration: 0.18, ease: 'power1.inOut', svgOrigin: RIG_PIVOTS.stemBase }, 0.04)
    .to(refs.leaves.current, { rotation: 7, duration: 0.2, ease: 'power1.inOut', svgOrigin: RIG_PIVOTS.stemBase }, 0.22)
    .to(refs.leaves.current, { rotation: -2, duration: 0.22, ease: 'sine.out', svgOrigin: RIG_PIVOTS.stemBase }, 0.42);

  return tl;
}

function buildWaiting(refs) {
  const master = gsap.timeline();

  // Phase 1 (0 -> 0.28s): Ease smoothly into a patient waiting stance
  master
    .to(
      refs.torsoGroup.current,
      { x: 2, y: 0, rotation: 1.4, duration: 0.28, ease: 'power2.out', svgOrigin: RIG_PIVOTS.torso },
      0,
    )
    .to(
      refs.leftArm.current,
      { x: 1, y: 2, rotation: -8, duration: 0.28, ease: 'power2.out', svgOrigin: RIG_PIVOTS.leftShoulder },
      0,
    )
    .to(
      refs.rightArm.current,
      { x: -2, y: -1, rotation: -18, duration: 0.28, ease: 'power2.out', svgOrigin: RIG_PIVOTS.rightShoulder },
      0,
    )
    .to(refs.leftLeg.current, { scaleY: 1, rotation: 1.5, duration: 0.28, svgOrigin: RIG_PIVOTS.leftFoot }, 0)
    .to(refs.rightLeg.current, { scaleY: 1, rotation: 1.5, duration: 0.28, svgOrigin: RIG_PIVOTS.rightFoot }, 0)
    .to(refs.leaves.current, { rotation: -5, duration: 0.28, ease: 'sine.inOut', svgOrigin: RIG_PIVOTS.stemBase }, 0)
    .to(refs.leftEye.current, { scaleX: 1.05, scaleY: 1.05, duration: 0.24, svgOrigin: RIG_PIVOTS.leftEye }, 0)
    .to(refs.rightEye.current, { scaleX: 1.05, scaleY: 1.05, duration: 0.24, svgOrigin: RIG_PIVOTS.rightEye }, 0)
    .to(refs.shadow.current, { scaleX: 1, opacity: 1, duration: 0.28, svgOrigin: RIG_PIVOTS.shadow }, 0)
    .to([refs.dash1.current, refs.dash2.current], { opacity: 0.65, duration: 0.24 }, 0)
    .to(refs.dash3.current, { opacity: 0, duration: 0.2 }, 0);

  // Phase 2: Patient rhythmic waiting loop (weight shift, gentle foot tap, curious leaf tilt, and blinks)
  const loop = gsap.timeline({ repeat: -1, defaults: { ease: 'sine.inOut' } });

  loop
    .to(refs.torsoGroup.current, { x: -3, y: -3, rotation: -1.4, duration: 0.85, svgOrigin: RIG_PIVOTS.torso }, 0)
    .to(refs.leftLeg.current, { rotation: -2.4, scaleY: 1.02, duration: 0.85, svgOrigin: RIG_PIVOTS.leftFoot }, 0)
    .to(refs.rightLeg.current, { rotation: -2.2, scaleY: 1.03, duration: 0.85, svgOrigin: RIG_PIVOTS.rightFoot }, 0)
    .to(refs.torsoGroup.current, { x: 2.5, y: 0, rotation: 1.4, duration: 0.85, svgOrigin: RIG_PIVOTS.torso }, 0.85)
    .to(refs.leftLeg.current, { rotation: 1.8, scaleY: 1, duration: 0.85, svgOrigin: RIG_PIVOTS.leftFoot }, 0.85)
    .to(refs.rightLeg.current, { rotation: 1.6, scaleY: 0.99, duration: 0.85, svgOrigin: RIG_PIVOTS.rightFoot }, 0.85)
    .to(refs.torsoGroup.current, { x: -2.5, y: -3, rotation: -1.2, duration: 0.85, svgOrigin: RIG_PIVOTS.torso }, 1.7)
    .to(refs.leftLeg.current, { rotation: -2.2, scaleY: 1.02, duration: 0.85, svgOrigin: RIG_PIVOTS.leftFoot }, 1.7)
    .to(refs.rightLeg.current, { rotation: -2.0, scaleY: 1.03, duration: 0.85, svgOrigin: RIG_PIVOTS.rightFoot }, 1.7)
    .to(refs.torsoGroup.current, { x: 2, y: 0, rotation: 1.4, duration: 0.85, svgOrigin: RIG_PIVOTS.torso }, 2.55)
    .to(refs.leftLeg.current, { rotation: 1.5, scaleY: 1, duration: 0.85, svgOrigin: RIG_PIVOTS.leftFoot }, 2.55)
    .to(refs.rightLeg.current, { rotation: 1.5, scaleY: 1, duration: 0.85, svgOrigin: RIG_PIVOTS.rightFoot }, 2.55);

  // Patient waiting arm gestures
  loop
    .to(refs.rightArm.current, { rotation: -10, duration: 0.55, svgOrigin: RIG_PIVOTS.rightShoulder }, 0)
    .to(refs.rightArm.current, { rotation: -22, duration: 0.55, svgOrigin: RIG_PIVOTS.rightShoulder }, 0.55)
    .to(refs.rightArm.current, { rotation: -12, duration: 0.6, svgOrigin: RIG_PIVOTS.rightShoulder }, 1.1)
    .to(refs.rightArm.current, { rotation: -18, duration: 1.7, svgOrigin: RIG_PIVOTS.rightShoulder }, 1.7)
    .to(refs.leftArm.current, { rotation: -3, duration: 1.7, svgOrigin: RIG_PIVOTS.leftShoulder }, 0)
    .to(refs.leftArm.current, { rotation: -8, duration: 1.7, svgOrigin: RIG_PIVOTS.leftShoulder }, 1.7);

  // Curious waiting leaf sway + gentle dash breath
  loop
    .to(refs.leaves.current, { rotation: 6, duration: 1.7, svgOrigin: RIG_PIVOTS.stemBase }, 0)
    .to(refs.leaves.current, { rotation: -5, duration: 1.7, svgOrigin: RIG_PIVOTS.stemBase }, 1.7)
    .to([refs.dash1.current, refs.dash2.current], { opacity: 0.9, duration: 0.85 }, 0)
    .to([refs.dash1.current, refs.dash2.current], { opacity: 0.45, duration: 0.85 }, 0.85)
    .to([refs.dash1.current, refs.dash2.current], { opacity: 0.9, duration: 0.85 }, 1.7)
    .to([refs.dash1.current, refs.dash2.current], { opacity: 0.65, duration: 0.85 }, 2.55);

  // Natural patient eye blinks
  [1.25, 2.75].forEach((atTime) => {
    loop
      .to(refs.leftEye.current, { scaleY: 0.08, duration: 0.06, ease: 'power1.in', svgOrigin: RIG_PIVOTS.leftEye }, atTime)
      .to(refs.rightEye.current, { scaleY: 0.08, duration: 0.06, ease: 'power1.in', svgOrigin: RIG_PIVOTS.rightEye }, atTime)
      .to(refs.leftEye.current, { scaleY: 1.05, duration: 0.09, ease: 'power1.out', svgOrigin: RIG_PIVOTS.leftEye }, atTime + 0.06)
      .to(refs.rightEye.current, { scaleY: 1.05, duration: 0.09, ease: 'power1.out', svgOrigin: RIG_PIVOTS.rightEye }, atTime + 0.06);
  });

  master.add(loop, 0.28);
  return master;
}

const VARIANT_MODES = {
  home: (mood) => mood,
  recommendation: (mood) => (mood === 'idle' ? 'excited' : mood),
  chatbot: (mood) => (mood === 'idle' ? 'answering' : mood),
  loading: () => 'idle',
};

export function buildMascotTimeline(variant, mood, refs) {
  const effectiveMood = (VARIANT_MODES[variant] || VARIANT_MODES.home)(mood);
  if (effectiveMood === 'excited') return buildExcited(refs);
  if (effectiveMood === 'answering') return buildAnswering(refs);
  if (effectiveMood === 'waiting') return buildWaiting(refs);
  return smoothToIdle(refs);
}
