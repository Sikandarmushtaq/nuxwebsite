'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, useAnimationControls } from 'framer-motion';

interface MessagesRobotState {
  isTyping: boolean;
  justSent: boolean;
  justFailed: boolean;
  newMessageReceived: boolean;
  idleSeconds: number;
  lastEmoji: string | null;
  isGroupChat: boolean;
  hasUnread: boolean;
  isSending: boolean;
  longMessage: boolean;
}

interface RobotMascotProps {
  isInCall: boolean;
  digitCount?: number;
  isRegistered?: boolean;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  callState?: 'idle' | 'dialing' | 'connected' | 'hold' | 'error' | 'ended';
  compact?: boolean;
  messagesState?: MessagesRobotState | null;
}

export function RobotMascot({
  isInCall,
  digitCount = 0,
  isRegistered = true,
  containerRef,
  callState = 'idle',
  compact = false,
  messagesState = null,
}: RobotMascotProps) {
  const [isBlinking, setIsBlinking] = useState(false);
  const [isLaunching, setIsLaunching] = useState(false);
  const [forceSleep, setForceSleep] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [eyeOffset, setEyeOffset] = useState({ x: 0, y: 0 });
  const [headTilt, setHeadTilt] = useState(0);
  const [emotion, setEmotion] = useState<'idle' | 'surprised' | 'excited' | 'happy' | 'sad'>(
    'idle'
  );
  const [bounceKey, setBounceKey] = useState(0);
  const [pointing, setPointing] = useState(false);
  const posControls = useAnimationControls();
  const robotRef = useRef<HTMLDivElement>(null);
  const prevDigitCount = useRef(0);
  const emotionTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dynamically find the call button anywhere on the page and compute offset from robot's current position
  const getCallButtonOffset = useCallback(() => {
    if (!robotRef.current) return null;

    // Find the call button anywhere in the DOM
    const callBtn = document.querySelector('button[aria-label^="Call "]') as HTMLElement | null;
    if (!callBtn) return null;

    const btnRect = callBtn.getBoundingClientRect();
    const robotRect = robotRef.current.getBoundingClientRect();

    const targetX = btnRect.right + 15 - 63 - robotRect.left;
    const targetY = btnRect.top + btnRect.height / 2 - robotRect.height * 0.35 - 50 - robotRect.top;

    return { x: targetX, y: targetY };
  }, []);

  // React to call state changes
  const prevCallState = useRef(callState);
  useEffect(() => {
    if (callState === prevCallState.current) return;

    if (callState === 'connected') {
      setEmotion('happy');
      setForceSleep(false);
      setIsShaking(false);
    } else if (callState === 'hold') {
      setForceSleep(true);
      setEmotion('idle');
    } else if (callState === 'error') {
      setEmotion('sad');
      setForceSleep(false);
      setHeadTilt(-3);
    } else if (callState === 'ended') {
      // Was connected? Panic shake then sad
      if (prevCallState.current === 'connected') {
        setEmotion('surprised');
        setIsShaking(true);
        setTimeout(() => {
          setIsShaking(false);
          setEmotion('sad');
          setTimeout(() => setEmotion('idle'), 2000);
        }, 1000);
      } else {
        setEmotion('idle');
      }
      setForceSleep(false);
    } else if (callState === 'idle') {
      setForceSleep(false);
      setIsShaking(false);
      setEmotion('idle');
      setHeadTilt(0);
    }

    prevCallState.current = callState;
  }, [callState]);

  // Messages page reactions — use refs to avoid re-triggering the same reaction
  const prevMsgTyping = useRef(false);
  const prevMsgSent = useRef(false);
  const prevMsgNewMsg = useRef(false);
  const prevMsgEmoji = useRef<string | null>(null);
  const prevMsgIdle = useRef(0);
  const prevMsgState = useRef<boolean>(false);

  useEffect(() => {
    // Wake up when messagesState disappears (user became active again)
    if (!messagesState && prevMsgState.current && forceSleep) {
      setForceSleep(false);
      setEmotion('surprised');
      setBounceKey((k) => k + 1);
      setTimeout(() => setEmotion('idle'), 400);
    }
    prevMsgState.current = !!messagesState;
    if (!messagesState) return;
    const ms = messagesState;

    // Sleeping after 15s idle
    if (ms.idleSeconds >= 15 && !ms.isTyping && !forceSleep) {
      setForceSleep(true);
      setEmotion('idle');
    }

    // Wake up from sleep when typing starts
    if (ms.isTyping && !prevMsgTyping.current && forceSleep) {
      setForceSleep(false);
      setEmotion('surprised');
      setBounceKey((k) => k + 1);
      setTimeout(() => setEmotion('excited'), 400);
    }

    // Just sent successfully — celebrate (trigger once)
    if (ms.justSent && !prevMsgSent.current) {
      setEmotion('happy');
      setBounceKey((k) => k + 1);
      setForceSleep(false);
    }

    // Send failed — sad
    if (ms.justFailed) {
      setEmotion('sad');
      setForceSleep(false);
    }

    // New incoming message (trigger once)
    if (ms.newMessageReceived && !prevMsgNewMsg.current) {
      setEmotion('surprised');
      setBounceKey((k) => k + 1);
      setForceSleep(false);
      setTimeout(() => {
        setEyeOffset({ x: 6, y: 0 });
        setEmotion('excited');
      }, 500);
      setTimeout(() => {
        setEyeOffset({ x: -4, y: 0 });
      }, 1000);
      setTimeout(() => {
        setEmotion('idle');
      }, 1500);
    }

    // Emoji mirroring — only on new emoji
    if (ms.lastEmoji && ms.isTyping && ms.lastEmoji !== prevMsgEmoji.current) {
      const happyEmojis = ['😊', '😄', '😁', '🙂', '😀', '🥰', '😍', '❤️', '💕', '👍', '🎉', '✨'];
      const sadEmojis = ['😢', '😭', '😞', '😔', '💔', '😿'];
      const surprisedEmojis = ['😮', '😲', '😱', '🤯', '😳', '🫢'];
      if (happyEmojis.includes(ms.lastEmoji)) setEmotion('happy');
      else if (sadEmojis.includes(ms.lastEmoji)) setEmotion('sad');
      else if (surprisedEmojis.includes(ms.lastEmoji)) setEmotion('surprised');
      else setEmotion('excited');
    }

    // Started typing (not emoji) — excited
    if (ms.isTyping && !prevMsgTyping.current && !ms.lastEmoji) {
      setEmotion('excited');
      setForceSleep(false);
    }

    // Stopped typing — back to idle (after a short delay to not interrupt celebrations)
    if (!ms.isTyping && prevMsgTyping.current && !ms.justSent && !ms.newMessageReceived) {
      setTimeout(() => setEmotion('idle'), 500);
    }

    // Update prev refs
    prevMsgTyping.current = ms.isTyping;
    prevMsgSent.current = ms.justSent;
    prevMsgNewMsg.current = ms.newMessageReceived;
    prevMsgEmoji.current = ms.lastEmoji;
    prevMsgIdle.current = ms.idleSeconds;
  }, [messagesState, forceSleep]);

  // Mouse tracking (idle only)
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!robotRef.current || pointing) return;
      const rect = robotRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height * 0.35;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const maxEye = 8;
      const factor = Math.min(dist / 200, 1) * maxEye;
      setEyeOffset({
        x: dist > 0 ? (dx / dist) * factor : 0,
        y: dist > 0 ? (dy / dist) * factor : 0,
      });
      setHeadTilt(dist > 0 ? (dx / dist) * factor * 1.5 : 0);
    };
    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, [pointing]);

  // Blink
  useEffect(() => {
    const blink = () => {
      setIsBlinking(true);
      setTimeout(() => setIsBlinking(false), 120);
    };
    const iv = setInterval(
      () => {
        blink();
        if (Math.random() > 0.6) setTimeout(blink, 250);
      },
      2500 + Math.random() * 2000
    );
    return () => clearInterval(iv);
  }, []);

  // Fly to call button / fly back
  const flyToButton = useCallback(() => {
    const offset = getCallButtonOffset();
    if (!offset) return;
    setEmotion('excited');
    setPointing(true);
    setEyeOffset({ x: -3, y: 3 });
    setHeadTilt(-6);
    posControls.start({
      x: offset.x,
      y: offset.y,
      transition: { type: 'spring', stiffness: 80, damping: 13 },
    });
  }, [getCallButtonOffset, posControls]);

  const flyBack = useCallback(() => {
    setEmotion('idle');
    setPointing(false);
    setHeadTilt(0);
    posControls.start({
      x: 0,
      y: 0,
      transition: { type: 'spring', stiffness: 80, damping: 13 },
    });
  }, [posControls]);

  useEffect(() => {
    if (emotionTimeout.current) clearTimeout(emotionTimeout.current);

    if (isInCall) {
      // Rocket launch! Fire from bottom, fly upward
      setIsLaunching(true);
      setPointing(false);
      setEmotion('excited');
      // Shake briefly then launch
      posControls.start({
        y: -800,
        opacity: [1, 1, 1, 0],
        transition: { duration: 1, ease: 'easeIn', delay: 0.3 },
      });
      prevDigitCount.current = digitCount;
      return;
    } else if (isLaunching) {
      // Call ended — fly in from bottom-right with fire
      setEmotion('excited');
      posControls.set({ x: 300, y: 500, opacity: 0 });
      posControls.start({
        x: 0,
        y: 0,
        opacity: [0, 1, 1, 1],
        transition: { duration: 1.2, ease: 'easeOut' },
      });
      setTimeout(() => {
        setIsLaunching(false);
        setEmotion('idle');
      }, 1300);
    }

    if (digitCount > 0 && prevDigitCount.current === 0) {
      // First digit → surprised then fly
      setEmotion('surprised');
      setBounceKey((k) => k + 1);
      emotionTimeout.current = setTimeout(flyToButton, 450);
    } else if (digitCount > prevDigitCount.current && pointing) {
      setBounceKey((k) => k + 1);
    } else if (digitCount > 0 && !pointing) {
      // Fast typing — ensure we fly
      flyToButton();
    } else if (digitCount === 0 && prevDigitCount.current > 0) {
      flyBack();
    }
    prevDigitCount.current = digitCount;
  }, [digitCount, isInCall, posControls, pointing, flyToButton, flyBack]);

  // Initial appear
  useEffect(() => {
    const t = setTimeout(
      () => {
        posControls.start({
          x: 0,
          y: 0,
          opacity: 1,
          transition: compact
            ? { duration: 0.5, ease: 'easeOut' }
            : { type: 'spring', stiffness: 120, damping: 14 },
        });
      },
      compact ? 300 : 600
    );
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (emotionTimeout.current) clearTimeout(emotionTimeout.current);
    };
  }, []);

  const ex = eyeOffset.x,
    ey = eyeOffset.y;
  const isSurprised = emotion === 'surprised';
  const isExcited = emotion === 'excited';
  const isHappy = emotion === 'happy';
  const isSad = emotion === 'sad';
  const isSleeping = forceSleep;
  const hasDigits = digitCount > 0;

  // Antenna color based on state
  const antennaColor = !isRegistered
    ? '#ef4444'
    : callState === 'connected'
      ? '#22c55e'
      : callState === 'hold'
        ? '#f59e0b'
        : callState === 'error' || callState === 'ended'
          ? '#ef4444'
          : messagesState?.isTyping
            ? '#a855f7' // purple when typing messages
            : messagesState?.justSent
              ? '#22c55e' // green on send success
              : hasDigits
                ? '#22c55e'
                : '#3b82f6';

  // Antenna pulse speed — faster when typing messages
  const antennaPulseDur = messagesState?.isTyping ? '0.8s' : '2s';

  // Mouth changes with emotion
  const mouthPath = isSurprised
    ? 'M56 76 Q65 82 74 76 Q74 84 65 84 Q56 84 56 76' // O shape
    : isHappy || isExcited
      ? 'M48 74 Q65 88 82 74' // big grin
      : isSad
        ? 'M54 82 Q65 74 76 82' // frown
        : isSleeping
          ? 'M58 78 L72 78' // flat line
          : 'M54 76 Q65 82 76 76'; // normal smile

  // Eyes closed when sleeping
  const eyesClosed = isSleeping || isBlinking;

  const robotScale = compact ? (messagesState ? 0.75 : 0.6) : pointing ? 0.55 : 1;

  return (
    <motion.div
      ref={robotRef}
      className={
        compact
          ? 'relative z-50 pointer-events-none select-none'
          : 'absolute -right-28 top-[20%] z-50 pointer-events-none select-none'
      }
      initial={{ x: compact ? 0 : 120, y: 0, opacity: 0 }}
      animate={posControls}
    >
      {/* Shake — launch or panic */}
      <motion.div
        animate={isLaunching || isShaking ? { x: [0, -3, 3, -2, 2, -1, 1, 0] } : { x: 0 }}
        transition={
          isLaunching || isShaking
            ? { duration: 0.3, repeat: isShaking ? 3 : 1 }
            : { duration: 0.1 }
        }
      >
        <motion.div
          animate={{ scale: robotScale }}
          transition={{ type: 'spring', stiffness: 200, damping: 18 }}
          style={{ originX: '50%', originY: '50%' }}
        >
          <motion.div
            animate={
              isLaunching
                ? { y: 0, scaleX: 1, scaleY: 1 }
                : isHappy
                  ? { y: [0, -8, 0, -4, 0], scaleX: [1, 0.96, 1], scaleY: [1, 1.04, 1] }
                  : { y: [0, -4, 0], scaleX: [1, 0.98, 1], scaleY: [1, 1.02, 1] }
            }
            transition={{
              duration: isHappy ? 1.5 : hasDigits ? 2 : 3.5,
              repeat: isLaunching ? 0 : Infinity,
              ease: 'easeInOut',
            }}
          >
            <motion.div
              key={bounceKey}
              initial={bounceKey > 0 ? { y: 0 } : false}
              animate={bounceKey > 0 ? { y: [0, -10, 0] } : {}}
              transition={{ duration: 0.3 }}
            >
              <motion.div
                animate={{ rotate: headTilt }}
                transition={{ type: 'spring', stiffness: 150, damping: 12 }}
                style={{ originX: '50%', originY: '60%' }}
              >
                <svg
                  width="190"
                  height="250"
                  viewBox="-20 -5 160 205"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <defs>
                    <radialGradient id="rh" cx="40%" cy="35%" r="60%">
                      <stop offset="0%" stopColor="#fff" />
                      <stop offset="60%" stopColor="#f1f5f9" />
                      <stop offset="100%" stopColor="#dae2ed" />
                    </radialGradient>
                    <radialGradient id="rbd" cx="40%" cy="30%" r="65%">
                      <stop offset="0%" stopColor="#f8fafc" />
                      <stop offset="50%" stopColor="#e8eef6" />
                      <stop offset="100%" stopColor="#cbd5e1" />
                    </radialGradient>
                    <radialGradient id="re" cx="35%" cy="30%" r="60%">
                      <stop offset="0%" stopColor="#1e3a5f" />
                      <stop offset="100%" stopColor="#0c1929" />
                    </radialGradient>
                    <linearGradient id="rv" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#1e88e5" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#1565c0" stopOpacity="0.08" />
                    </linearGradient>
                    <filter id="rs">
                      <feDropShadow dx="0" dy="4" stdDeviation="6" floodOpacity="0.15" />
                    </filter>
                    <filter id="rg">
                      <feGaussianBlur stdDeviation="3" result="b" />
                      <feMerge>
                        <feMergeNode in="b" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Antenna */}
                  <g>
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      values="0 65 28;5 65 28;-5 65 28;3 65 28;-3 65 28;0 65 28"
                      dur="6s"
                      repeatCount="indefinite"
                    />
                    <line
                      x1="65"
                      y1="28"
                      x2="65"
                      y2="8"
                      stroke="#94a3b8"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                    />
                    <circle key={antennaPulseDur} cx="65" cy="7" r="6" fill={antennaColor}>
                      <animate
                        attributeName="opacity"
                        values="0.7;1;0.7"
                        dur={antennaPulseDur}
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle cx="63" cy="5" r="2" fill="white" opacity="0.5" />
                  </g>

                  {/* Head */}
                  <g filter="url(#rs)">
                    <rect x="20" y="28" width="90" height="72" rx="30" fill="url(#rh)" />
                    <rect
                      x="20"
                      y="28"
                      width="90"
                      height="72"
                      rx="30"
                      stroke="#c8d6e5"
                      strokeWidth="1"
                      fill="none"
                    />
                    <ellipse cx="55" cy="38" rx="30" ry="8" fill="white" opacity="0.4" />
                  </g>
                  <rect x="30" y="42" width="70" height="42" rx="18" fill="url(#rv)" />

                  {/* Eyebrows */}
                  <line
                    x1="40"
                    y1={isSurprised ? 42 : 47}
                    x2="56"
                    y2={isSurprised ? 42 : 47}
                    stroke="#64748b"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <line
                    x1="68"
                    y1={isSurprised ? 42 : 47}
                    x2="82"
                    y2={isSurprised ? 42 : 47}
                    stroke="#64748b"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {/* Eyes */}
                  {eyesClosed ? (
                    <>
                      <line
                        x1="42"
                        y1="59"
                        x2="58"
                        y2="59"
                        stroke="#0f172a"
                        strokeWidth="3.5"
                        strokeLinecap="round"
                      />
                      <line
                        x1="70"
                        y1="59"
                        x2="84"
                        y2="59"
                        stroke="#0f172a"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </>
                  ) : (
                    <>
                      <g>
                        <ellipse
                          cx="50"
                          cy="58"
                          rx={isSurprised ? 14 : 12}
                          ry={isSurprised ? 14 : 11}
                          fill="url(#re)"
                        />
                        <circle cx={50 + ex} cy={58 + ey} r={isSurprised ? 3 : 5} fill="#0c1929" />
                        <circle
                          cx={47 + ex * 0.5}
                          cy={55 + ey * 0.5}
                          r={isSurprised ? 5 : 4}
                          fill="white"
                          opacity="0.9"
                        />
                        <circle
                          cx={53 + ex * 0.3}
                          cy={61 + ey * 0.3}
                          r="2"
                          fill="white"
                          opacity="0.5"
                        />
                      </g>
                      <g>
                        <ellipse
                          cx="77"
                          cy="58"
                          rx={isSurprised ? 12 : 10}
                          ry={isSurprised ? 12 : 9.5}
                          fill="url(#re)"
                        />
                        <circle
                          cx={77 + ex}
                          cy={58 + ey}
                          r={isSurprised ? 2.5 : 4}
                          fill="#0c1929"
                        />
                        <circle
                          cx={74 + ex * 0.5}
                          cy={55 + ey * 0.5}
                          r={isSurprised ? 4 : 3.2}
                          fill="white"
                          opacity="0.9"
                        />
                        <circle
                          cx={80 + ex * 0.3}
                          cy={61 + ey * 0.3}
                          r="1.6"
                          fill="white"
                          opacity="0.5"
                        />
                      </g>
                    </>
                  )}

                  {/* Cheeks */}
                  <ellipse
                    cx="36"
                    cy="72"
                    rx="6"
                    ry="3.5"
                    fill="#fca5a5"
                    opacity={isExcited ? 0.4 : 0.2}
                  />
                  <ellipse
                    cx="90"
                    cy="72"
                    rx="5"
                    ry="3"
                    fill="#fca5a5"
                    opacity={isExcited ? 0.35 : 0.15}
                  />

                  {/* Mouth */}
                  <path
                    d={mouthPath}
                    stroke="#475569"
                    strokeWidth="2"
                    strokeLinecap="round"
                    fill={isSurprised ? '#475569' : 'none'}
                    fillOpacity={isSurprised ? 0.15 : 0}
                  />

                  {/* Ears */}
                  <rect
                    x="10"
                    y="50"
                    width="14"
                    height="24"
                    rx="7"
                    fill="url(#rbd)"
                    stroke="#c8d6e5"
                    strokeWidth="1"
                  />
                  <rect
                    x="106"
                    y="52"
                    width="12"
                    height="20"
                    rx="6"
                    fill="url(#rbd)"
                    stroke="#c8d6e5"
                    strokeWidth="1"
                  />

                  {/* Cape */}
                  <path fill="#2563eb" opacity="0.85">
                    <animate
                      attributeName="d"
                      values="M40 96 Q30 120 22 155 Q45 162 65 160 Q85 162 108 155 Q100 120 90 96 Z;M40 96 Q28 122 18 158 Q45 165 65 162 Q85 165 112 158 Q102 122 90 96 Z;M40 96 Q32 118 25 152 Q45 160 65 158 Q85 160 105 152 Q98 118 90 96 Z;M40 96 Q30 120 22 155 Q45 162 65 160 Q85 162 108 155 Q100 120 90 96 Z"
                      dur="4s"
                      repeatCount="indefinite"
                    />
                  </path>

                  {/* Body */}
                  <g filter="url(#rs)">
                    <rect x="30" y="98" width="70" height="50" rx="16" fill="url(#rbd)" />
                    <rect
                      x="30"
                      y="98"
                      width="70"
                      height="50"
                      rx="16"
                      stroke="#c8d6e5"
                      strokeWidth="1"
                      fill="none"
                    />
                    <ellipse cx="58" cy="106" rx="22" ry="6" fill="white" opacity="0.3" />
                    <text
                      x="65"
                      y="132"
                      textAnchor="middle"
                      fontSize="24"
                      fontWeight="800"
                      fontFamily="system-ui, sans-serif"
                      fill="#3b82f6"
                      opacity="0.45"
                    >
                      N
                    </text>
                  </g>
                  <rect
                    x="50"
                    y="94"
                    width="30"
                    height="8"
                    rx="4"
                    fill="url(#rbd)"
                    stroke="#c8d6e5"
                    strokeWidth="0.8"
                  />

                  {/* Right arm */}
                  <g>
                    <animateTransform
                      attributeName="transform"
                      type="rotate"
                      values="0 100 110;2 100 110;0 100 110;-2 100 110;0 100 110"
                      dur="5s"
                      repeatCount="indefinite"
                    />
                    <path
                      d="M100 110 Q110 108 120 110"
                      stroke="#c8d6e5"
                      strokeWidth="13"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M100 110 Q110 108 120 110"
                      stroke="url(#rbd)"
                      strokeWidth="11"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <circle
                      cx="120"
                      cy="110"
                      r="7"
                      fill="url(#rbd)"
                      stroke="#c8d6e5"
                      strokeWidth="1"
                    />
                    <ellipse cx="118" cy="108" rx="3" ry="2" fill="white" opacity="0.25" />
                  </g>

                  {/* Left arm — pointing or idle */}
                  {pointing ? (
                    <g>
                      <path
                        d="M30 110 Q18 108 6 112"
                        stroke="#c8d6e5"
                        strokeWidth="13"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <path
                        d="M30 110 Q18 108 6 112"
                        stroke="url(#rbd)"
                        strokeWidth="11"
                        strokeLinecap="round"
                        fill="none"
                      />
                      {/* Fist */}
                      <circle
                        cx="6"
                        cy="113"
                        r="7"
                        fill="url(#rbd)"
                        stroke="#c8d6e5"
                        strokeWidth="1"
                      />
                      <ellipse cx="4" cy="111" rx="3" ry="2" fill="white" opacity="0.25" />
                      {/* Index finger pointing left */}
                      <path
                        d="M-1 109 Q-5 108.5 -10 109 Q-12 109.5 -12 110.5 Q-12 111.5 -10 112 Q-5 112 -1 112 Z"
                        fill="url(#rbd)"
                        stroke="#c8d6e5"
                        strokeWidth="0.8"
                      />
                      <path
                        d="M-2 109.5 Q-6 109.2 -10 109.5"
                        stroke="white"
                        strokeWidth="0.8"
                        strokeLinecap="round"
                        opacity="0.3"
                        fill="none"
                      />
                    </g>
                  ) : (
                    <g>
                      <animateTransform
                        attributeName="transform"
                        type="rotate"
                        values="0 30 110;-2 30 110;0 30 110;2 30 110;0 30 110"
                        dur="5s"
                        repeatCount="indefinite"
                      />
                      <path
                        d="M30 110 Q20 108 10 110"
                        stroke="#c8d6e5"
                        strokeWidth="13"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <path
                        d="M30 110 Q20 108 10 110"
                        stroke="url(#rbd)"
                        strokeWidth="11"
                        strokeLinecap="round"
                        fill="none"
                      />
                      <circle
                        cx="10"
                        cy="110"
                        r="7"
                        fill="url(#rbd)"
                        stroke="#c8d6e5"
                        strokeWidth="1"
                      />
                      <ellipse cx="8" cy="108" rx="3" ry="2" fill="white" opacity="0.25" />
                    </g>
                  )}
                  {/* Rocket fire — only visible during launch, uses CSS animation to avoid framer d issues */}
                  {isLaunching && (
                    <g>
                      {/* Outer flame — orange, flickering via opacity */}
                      <path d="M42 148 Q52 172 65 192 Q78 172 88 148" fill="#f97316">
                        <animate
                          attributeName="opacity"
                          values="0.9;1;0.7;0.9"
                          dur="0.3s"
                          repeatCount="indefinite"
                        />
                      </path>
                      {/* Mid flame — yellow */}
                      <path d="M50 148 Q57 168 65 182 Q73 168 80 148" fill="#fbbf24">
                        <animate
                          attributeName="opacity"
                          values="0.8;1;0.7;0.8"
                          dur="0.25s"
                          repeatCount="indefinite"
                        />
                      </path>
                      {/* Core flame — white hot */}
                      <path d="M56 148 Q61 160 65 170 Q69 160 74 148" fill="#fef3c7">
                        <animate
                          attributeName="opacity"
                          values="0.7;1;0.6;0.7"
                          dur="0.2s"
                          repeatCount="indefinite"
                        />
                      </path>
                      {/* Flickering flame tips — tiny triangles that jitter */}
                      <path d="M48 148 L52 175 L56 148" fill="#fb923c">
                        <animate
                          attributeName="opacity"
                          values="0;0.8;0;0.6;0"
                          dur="0.35s"
                          repeatCount="indefinite"
                        />
                      </path>
                      <path d="M74 148 L78 175 L82 148" fill="#fb923c">
                        <animate
                          attributeName="opacity"
                          values="0.6;0;0.8;0;0.6"
                          dur="0.3s"
                          repeatCount="indefinite"
                        />
                      </path>
                      {/* Smoke — pure SVG animations, no framer */}
                      {[0, 1, 2, 3, 4].map((i) => (
                        <circle key={i} cx={50 + i * 6} cy={160} r={3} fill="#9ca3af">
                          <animate
                            attributeName="cy"
                            values={`160;${185 + i * 6}`}
                            dur="0.7s"
                            repeatCount="indefinite"
                            begin={`${i * 0.1}s`}
                          />
                          <animate
                            attributeName="opacity"
                            values="0.4;0"
                            dur="0.7s"
                            repeatCount="indefinite"
                            begin={`${i * 0.1}s`}
                          />
                          <animate
                            attributeName="r"
                            values="2;5"
                            dur="0.7s"
                            repeatCount="indefinite"
                            begin={`${i * 0.1}s`}
                          />
                        </circle>
                      ))}
                    </g>
                  )}

                  {/* Sleeping Z's — float up from head */}
                  {isSleeping && (
                    <g>
                      <text x="85" y="28" fontSize="20" fontWeight="900" fill="#3b82f6">
                        <animate
                          attributeName="y"
                          values="28;0"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                        <animate
                          attributeName="opacity"
                          values="0.9;0"
                          dur="2s"
                          repeatCount="indefinite"
                        />
                        Z
                      </text>
                      <text x="100" y="18" fontSize="26" fontWeight="900" fill="#3b82f6">
                        <animate
                          attributeName="y"
                          values="18;-15"
                          dur="2.5s"
                          repeatCount="indefinite"
                          begin="0.6s"
                        />
                        <animate
                          attributeName="opacity"
                          values="0.8;0"
                          dur="2.5s"
                          repeatCount="indefinite"
                          begin="0.6s"
                        />
                        Z
                      </text>
                      <text x="112" y="8" fontSize="16" fontWeight="900" fill="#3b82f6">
                        <animate
                          attributeName="y"
                          values="8;-20"
                          dur="1.8s"
                          repeatCount="indefinite"
                          begin="1.2s"
                        />
                        <animate
                          attributeName="opacity"
                          values="0.7;0"
                          dur="1.8s"
                          repeatCount="indefinite"
                          begin="1.2s"
                        />
                        Z
                      </text>
                    </g>
                  )}

                  {/* Sad tear — drops from right eye */}
                  {isSad && (
                    <ellipse cx="80" cy="66" rx="2" ry="3" fill="#93c5fd" opacity="0.7">
                      <animate
                        attributeName="cy"
                        values="66;82"
                        dur="1.5s"
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        values="0.7;0"
                        dur="1.5s"
                        repeatCount="indefinite"
                      />
                    </ellipse>
                  )}
                </svg>
              </motion.div>
            </motion.div>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
