"use client"

import { useEffect, useRef, useState } from "react"
import type { ChadMood } from "@/lib/chad-brain"

export interface Utterance {
  id: string
  text: string
}

interface ChadAvatarProps {
  mood: ChadMood
  isTyping?: boolean
  utterance?: Utterance | null
  muted?: boolean
  size?: "sm" | "lg"
}

const AUDIO_SPEED = 1.6

/** Voice clips are not committed (see README); lines without a clip are simply silent. */
const CLIPS: Record<string, string> = {
  okay: "/okay.mp3",
  "all good": "/all good.mp3",
  sure: "/sure.mp3",
  word: "/word.mp3",
  haha: "/haha.mp3",
  nah: "/nah.mp3",
}

const clipFor = (text: string) => CLIPS[text.toLowerCase().replace(/[.!?]+$/, "").trim()]

const clipAvailability = new Map<string, Promise<boolean>>()

function isClipAvailable(clip: string): Promise<boolean> {
  if (!clipAvailability.has(clip)) {
    clipAvailability.set(
      clip,
      fetch(clip, { method: "HEAD" })
        .then((res) => res.ok)
        .catch(() => false),
    )
  }
  return clipAvailability.get(clip)!
}

export const MOOD_LABELS: Record<ChadMood, string> = {
  chill: "chill",
  pleased: "mildly pleased",
  confused: "mildly confused",
  away: "away (probably at the fridge)",
}

const MOOD_STYLES: Record<ChadMood, string> = {
  chill: "chad-breathe",
  pleased: "rotate-3 scale-105",
  confused: "-rotate-6",
  away: "grayscale opacity-40 scale-95",
}

const BADGES: Partial<Record<ChadMood, string>> = {
  pleased: "nice",
  confused: "?",
  away: "brb",
}

/** How far each eyelid (left, right) droops for a mood: 0 is wide open, 1 is shut. */
const LIDS: Record<ChadMood, [number, number]> = {
  chill: [0, 0],
  pleased: [0.3, 0.3],
  confused: [0.45, 0],
  away: [0.5, 0.5],
}

const SRC = "/chad.png"

const lidScale = (closed: number) => 1 + 2.3 * closed

export function ChadAvatar({ mood, isTyping = false, utterance, muted = false, size = "lg" }: ChadAvatarProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const mutedRef = useRef(muted)
  const [talking, setTalking] = useState(false)
  const [blinking, setBlinking] = useState(false)
  const isLarge = size === "lg"

  useEffect(() => {
    mutedRef.current = muted
  }, [muted])

  useEffect(() => {
    const audio = audioRef.current
    if (!utterance) return
    const clip = clipFor(utterance.text)
    const estimateMs = 250 + utterance.text.split(/\s+/).length * 330

    let cancelled = false
    let stopTimer: ReturnType<typeof setTimeout> | undefined
    const talkFor = (ms: number) => {
      setTalking(true)
      clearTimeout(stopTimer)
      stopTimer = setTimeout(() => setTalking(false), ms)
    }

    const canPlay = clip && audio && !mutedRef.current ? isClipAvailable(clip) : Promise.resolve(false)
    canPlay.then((available) => {
      if (cancelled) return
      if (!available || !audio || !clip) {
        talkFor(estimateMs)
        return
      }
      const speedVariation = AUDIO_SPEED + (Math.random() - 0.5) * 0.2
      const pitchVariation = 1 + (Math.random() - 0.5) * 0.1
      audio.src = clip
      audio.playbackRate = Math.max(0.8, Math.min(2.2, speedVariation * pitchVariation))
      audio.onplaying = () => talkFor(((audio.duration || 0.6) / audio.playbackRate) * 1000)
      audio.play().catch(() => talkFor(estimateMs))
    })

    return () => {
      cancelled = true
      clearTimeout(stopTimer)
      setTalking(false)
    }
  }, [utterance])

  useEffect(() => {
    if (!isLarge) return
    let timer: ReturnType<typeof setTimeout>
    const blinkOnce = () => {
      setBlinking(true)
      setTimeout(() => setBlinking(false), 130)
    }
    const schedule = () => {
      timer = setTimeout(() => {
        blinkOnce()
        if (Math.random() < 0.15) setTimeout(blinkOnce, 280)
        schedule()
      }, 2500 + Math.random() * 3500)
    }
    schedule()
    return () => clearTimeout(timer)
  }, [isLarge])

  const badge = BADGES[mood]
  const [leftLid, rightLid] = blinking ? [1, 1] : LIDS[mood]

  return (
    <div className="relative">
      <style jsx>{`
        @keyframes chad-breathe {
          0%,
          100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.02);
          }
        }
        @keyframes chad-glance {
          0%,
          70%,
          100% {
            transform: translateY(0);
          }
          80%,
          90% {
            transform: translateY(4%) rotate(-2deg);
          }
        }
        @keyframes chad-jaw {
          0%,
          100% {
            transform: translateY(0);
          }
          30% {
            transform: translateY(2.2%);
          }
          55% {
            transform: translateY(0.6%);
          }
          80% {
            transform: translateY(1.8%);
          }
        }
        .chad-breathe {
          animation: chad-breathe 4s ease-in-out infinite;
        }
        .chad-glance {
          animation: chad-glance 2.5s ease-in-out infinite;
        }
        .chad-layer {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        /* Face rig coordinates are percentages of chad.png; retune them if the image changes. */
        .chad-mouth-gap {
          position: absolute;
          left: 42.5%;
          width: 15%;
          top: 56.2%;
          height: 4%;
          border-radius: 50%;
          filter: blur(1.5px);
          background: radial-gradient(ellipse at 50% 30%, #1a0505 40%, #3a1410 100%);
        }
        .chad-jaw {
          clip-path: polygon(36% 56.2%, 64% 56.2%, 67% 62%, 63% 69%, 56% 74%, 44% 74%, 37% 69%, 33% 62%);
          -webkit-mask-image: linear-gradient(to right, transparent 36%, black 43%, black 57%, transparent 64%),
            linear-gradient(to bottom, black 66%, transparent 74%);
          -webkit-mask-composite: source-in;
          mask-image: linear-gradient(to right, transparent 36%, black 43%, black 57%, transparent 64%),
            linear-gradient(to bottom, black 66%, transparent 74%);
          mask-composite: intersect;
        }
        .chad-jaw-talking {
          animation: chad-jaw 0.32s ease-in-out infinite;
        }
        .chad-lid {
          transform-origin: 50% 33.2%;
          transition: transform 70ms ease-out;
        }
        /* Each lid is the strip of skin above the eye, stretched down over it. */
        .chad-lid-left {
          clip-path: inset(33.2% 54.6% 65% 35% round 45%);
          -webkit-mask-image: linear-gradient(to right, transparent 35.2%, black 37.5%, black 43%, transparent 45.2%);
          mask-image: linear-gradient(to right, transparent 35.2%, black 37.5%, black 43%, transparent 45.2%);
        }
        .chad-lid-right {
          clip-path: inset(33.2% 37% 65% 52.8% round 45%);
          -webkit-mask-image: linear-gradient(to right, transparent 53%, black 55.3%, black 60.6%, transparent 62.8%);
          mask-image: linear-gradient(to right, transparent 53%, black 55.3%, black 60.6%, transparent 62.8%);
        }
        .chad-lash {
          position: absolute;
          top: 38.3%;
          height: 0.7%;
          width: 7%;
          border-radius: 50%;
          background: rgba(40, 20, 10, 0.75);
          filter: blur(1px);
          transition: opacity 70ms ease-out;
        }
        @media (prefers-reduced-motion: reduce) {
          .chad-jaw-talking,
          .chad-glance,
          .chad-breathe {
            animation: none;
          }
        }
      `}</style>

      <div
        className={`${
          isLarge ? "w-48 h-48 md:w-56 md:h-56 border-4" : "w-9 h-9 border-2"
        } relative rounded-full overflow-hidden bg-black shadow-lg border-white transition-all duration-700 ${MOOD_STYLES[mood]}`}
      >
        <div className={`absolute inset-0 ${isTyping && mood !== "away" ? "chad-glance" : ""}`}>
          <img src={SRC} alt="Chad" className="chad-layer" />
          {isLarge && (
            <>
              <div className="chad-mouth-gap" />
              <img src={SRC} alt="" aria-hidden className={`chad-layer chad-jaw ${talking ? "chad-jaw-talking" : ""}`} />
              <img src={SRC} alt="" aria-hidden className="chad-layer chad-lid chad-lid-left" style={{ transform: `scaleY(${lidScale(leftLid)})` }} />
              <img src={SRC} alt="" aria-hidden className="chad-layer chad-lid chad-lid-right" style={{ transform: `scaleY(${lidScale(rightLid)})` }} />
              <div className="chad-lash" style={{ left: "36.7%", opacity: leftLid > 0.85 ? 1 : 0 }} />
              <div className="chad-lash" style={{ left: "54.5%", opacity: rightLid > 0.85 ? 1 : 0 }} />
            </>
          )}
        </div>
      </div>

      {isLarge && badge && (
        <div className="absolute -top-1 -right-1 bg-white text-gray-700 text-sm font-semibold px-3 py-1 rounded-full shadow border border-gray-200 animate-in fade-in zoom-in">
          {badge}
        </div>
      )}

      <div
        className={`absolute rounded-full border-white ${
          isLarge ? "bottom-2 right-3 w-6 h-6 border-4" : "-bottom-0.5 -right-0.5 w-3 h-3 border-2"
        } ${mood === "away" ? "bg-yellow-400" : "bg-green-500"}`}
      />

      <audio ref={audioRef} preload="none" />
    </div>
  )
}
