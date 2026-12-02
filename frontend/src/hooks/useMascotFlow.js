// 6-state interactive mascot state machine:
// wave (entrance, 2s) -> idle (breathing loop) <-> listen | think | point -> celebrate (action confirmed)
import { useCallback, useEffect, useRef, useState } from 'react';

const REDUCED_MOTION = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

export function useMascotFlow({ waveMs = 1200 } = {}) {
  const [pose, setPose] = useState('wave');
  const waveTimer = useRef(null);
  const confirmTimer = useRef(null);
  const activeLock = useRef(null); // 'celebrate' | 'think' | 'listen' | 'point' | null

  const clearTimers = useCallback(() => {
    if (waveTimer.current) {
      clearTimeout(waveTimer.current);
      waveTimer.current = null;
    }
    if (confirmTimer.current) {
      clearTimeout(confirmTimer.current);
      confirmTimer.current = null;
    }
  }, []);

  const scheduleIdle = useCallback(
    (delay = waveMs) => {
      if (waveTimer.current) clearTimeout(waveTimer.current);
      waveTimer.current = setTimeout(() => {
        if (!activeLock.current) setPose('idle');
      }, delay);
    },
    [waveMs],
  );

  // Initial Entrance & Greeting -> transitions to Idle Breathing Loop after 2s of no interaction
  useEffect(() => {
    scheduleIdle(waveMs);
    return clearTimers;
  }, [scheduleIdle, clearTimers, waveMs]);

  const setInteraction = useCallback((nextPose) => {
    if (activeLock.current === 'celebrate') return;
    activeLock.current = nextPose;
    if (waveTimer.current) clearTimeout(waveTimer.current);
    setPose(nextPose);
  }, []);

  const releaseInteraction = useCallback((fromPose) => {
    if (activeLock.current === 'celebrate') return;
    if (!fromPose || activeLock.current === fromPose) {
      activeLock.current = null;
      setPose('idle');
    }
  }, []);

  const startListening = useCallback(() => setInteraction('listen'), [setInteraction]);
  const stopListening = useCallback(() => releaseInteraction('listen'), [releaseInteraction]);

  const startThinking = useCallback(() => setInteraction('think'), [setInteraction]);
  const stopThinking = useCallback(() => releaseInteraction('think'), [releaseInteraction]);

  const startPointing = useCallback(() => setInteraction('point'), [setInteraction]);
  const stopPointing = useCallback(() => releaseInteraction('point'), [releaseInteraction]);

  const triggerWave = useCallback(() => {
    if (activeLock.current === 'celebrate') return;
    activeLock.current = null;
    setPose('wave');
    scheduleIdle(waveMs);
  }, [scheduleIdle, waveMs]);

  const triggerCelebrate = useCallback(
    (onDone, delayMs = 0) => {
      activeLock.current = 'celebrate';
      if (waveTimer.current) clearTimeout(waveTimer.current);
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
      setPose('celebrate');
      const wait = REDUCED_MOTION() ? 0 : delayMs;
      if (wait <= 0) {
        activeLock.current = null;
        onDone?.();
        return;
      }
      confirmTimer.current = setTimeout(() => {
        activeLock.current = null;
        onDone?.();
      }, wait);
    },
    [],
  );

  return {
    pose,
    setPose,
    startListening,
    stopListening,
    startThinking,
    stopThinking,
    startPointing,
    stopPointing,
    triggerWave,
    triggerCelebrate,
  };
}

