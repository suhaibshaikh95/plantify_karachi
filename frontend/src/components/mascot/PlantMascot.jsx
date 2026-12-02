// Reusable GSAP-animated layered soil-cube mascot.
// Maintains one persistent gsap.context() so mood changes cross-tween smoothly with zero jumps/gaps.
import { useEffect, useId, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { buildMascotTimeline, RIG_PIVOTS } from './presets';
import styles from './PlantMascot.module.css';

gsap.registerPlugin(useGSAP);

function CuteGlossyEye({ uid, cx, cy }) {
  return (
    <g>
      <ellipse cx={cx} cy={cy} rx="14.5" ry="16.5" fill={`url(#${uid}-eye-grad)`} />
      {/* Subtle lower rim shine */}
      <ellipse cx={cx + 2} cy={cy + 9} rx="6" ry="2.2" fill="#ffffff" opacity="0.16" />
      {/* Main glossy catchlight */}
      <ellipse cx={cx - 4.5} cy={cy - 6} rx="4.4" ry="5" transform={`rotate(-18 ${cx - 4.5} ${cy - 6})`} fill="#ffffff" />
      {/* Secondary tiny sparkle */}
      <circle cx={cx + 4.8} cy={cy + 4.6} r="1.9" fill="#ffffff" opacity="0.82" />
    </g>
  );
}

export default function PlantMascot({
  variant = 'home',
  mood = 'idle',
  size = 380,
  className = '',
  interactive = false,
  onClick,
  label,
  style,
}) {
  const uid = useId().replace(/:/g, '');
  const rootRef = useRef(null);
  const torsoGroupRef = useRef(null);
  const bodyRef = useRef(null);
  const leavesRef = useRef(null);
  const leftArmRef = useRef(null);
  const rightArmRef = useRef(null);
  const leftLegRef = useRef(null);
  const rightLegRef = useRef(null);
  const leftEyeRef = useRef(null);
  const rightEyeRef = useRef(null);
  const shadowRef = useRef(null);
  const dash1Ref = useRef(null);
  const dash2Ref = useRef(null);
  const dash3Ref = useRef(null);

  const ctxRef = useRef(null);
  const activeTlRef = useRef(null);

  const getRefs = () => ({
    torsoGroup: torsoGroupRef,
    body: bodyRef,
    leaves: leavesRef,
    leftArm: leftArmRef,
    rightArm: rightArmRef,
    leftLeg: leftLegRef,
    rightLeg: rightLegRef,
    leftEye: leftEyeRef,
    rightEye: rightEyeRef,
    shadow: shadowRef,
    dash1: dash1Ref,
    dash2: dash2Ref,
    dash3: dash3Ref,
  });

  // Persistent GSAP context: cleaned up only on unmount (never reverts mid-transition!)
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        ctxRef.current = gsap.context(() => {}, rootRef);
        return () => {
          activeTlRef.current?.kill();
          ctxRef.current?.revert();
          ctxRef.current = null;
        };
      });
      return () => mm.revert();
    },
    { scope: rootRef },
  );

  // Smoothly cross-tween to the new variant/mood without resetting live transforms
  useEffect(() => {
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) return;
    if (!ctxRef.current) return;

    activeTlRef.current?.kill();
    ctxRef.current.add(() => {
      const refs = getRefs();
      // Ensure eye origins stay locked before any tween
      gsap.set(refs.leftEye.current, { svgOrigin: RIG_PIVOTS.leftEye });
      gsap.set(refs.rightEye.current, { svgOrigin: RIG_PIVOTS.rightEye });
      activeTlRef.current = buildMascotTimeline(variant, mood, refs);
    });
  }, [variant, mood]);

  const height = Math.round((size * 700) / 640);
  const cls = [styles.root, interactive || onClick ? styles.interactive : '', className].join(' ');
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };

  const svg = (
    <svg
      className={styles.svg}
      viewBox="0 0 640 700"
      width={size}
      height={height}
      focusable="false"
      {...(onClick ? { 'aria-hidden': true } : a11y)}
    >
      <defs>
        <radialGradient id={`${uid}-shadow`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#142718" stopOpacity="0.26" />
          <stop offset="72%" stopColor="#142718" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-eye-grad`} cx="40%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#2f3631" />
          <stop offset="55%" stopColor="#111512" />
          <stop offset="100%" stopColor="#040504" />
        </radialGradient>
      </defs>

      {/* Ground shadow anchored beneath planted feet */}
      <ellipse ref={shadowRef} cx="312" cy="664" rx="116" ry="18" fill={`url(#${uid}-shadow)`} />

      {/* Legs extended behind cube bottom and anchored at ankles so feet never lift or show gaps */}
      <g ref={leftLegRef}>
        <image href="/mascot/parts/left-leg.png" x="0" y="0" width="640" height="700" />
      </g>
      <g ref={rightLegRef}>
        <image href="/mascot/parts/right-leg.png" x="0" y="0" width="640" height="700" />
      </g>

      {/* Upper body rig */}
      <g ref={torsoGroupRef}>
        <g ref={leftArmRef}>
          <image href="/mascot/parts/left-arm.png" x="15" y="0" width="640" height="700" />
        </g>

        <g ref={leavesRef}>
          <image href="/mascot/parts/leaves.png" x="0" y="0" width="640" height="700" />
        </g>

        <g ref={bodyRef}>
          <image href="/mascot/parts/body.png" x="0" y="0" width="640" height="700" />
        </g>

        {/* Larger, cuter glossy 3D vector eyes */}
        <g ref={leftEyeRef}>
          <CuteGlossyEye uid={uid} cx={238.2} cy={442.5} />
        </g>
        <g ref={rightEyeRef}>
          <CuteGlossyEye uid={uid} cx={331.6} cy={459.1} />
        </g>

        <g ref={rightArmRef}>
          <image href="/mascot/parts/right-arm.png" x="0" y="0" width="640" height="700" />
        </g>

        {/* 3 crisp dashes rendered LAST (above leaves) and clear of the right leaf tip */}
        <g className={styles.dashes}>
          <line ref={dash1Ref} x1="464" y1="172" x2="488" y2="140" opacity="0.78" />
          <line ref={dash2Ref} x1="478" y1="202" x2="514" y2="190" opacity="0.78" />
          <line ref={dash3Ref} x1="442" y1="148" x2="452" y2="110" opacity="0" />
        </g>
      </g>
    </svg>
  );

  if (onClick) {
    return (
      <button
        ref={rootRef}
        type="button"
        className={cls}
        style={style}
        onClick={onClick}
        aria-label={label || 'Ask Plantify Assistant'}
        data-variant={variant}
        data-mood={mood}
      >
        {svg}
      </button>
    );
  }

  return (
    <div ref={rootRef} className={cls} style={style} data-variant={variant} data-mood={mood}>
      {svg}
    </div>
  );
}
