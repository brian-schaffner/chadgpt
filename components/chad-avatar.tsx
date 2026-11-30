"use client"

import { useEffect, useRef } from "react"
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

export function ChadAvatar({ mood, isTyping = false, utterance, muted = false, size = "lg" }: ChadAvatarProps) {
  const audioRef = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !utterance || muted) return
    const clip = clipFor(utterance.text)
    if (!clip) return

    let cancelled = false
    isClipAvailable(clip).then((available) => {
      if (!available || cancelled) return
      const speedVariation = AUDIO_SPEED + (Math.random() - 0.5) * 0.2
      const pitchVariation = 1 + (Math.random() - 0.5) * 0.1
      audio.src = clip
      audio.playbackRate = Math.max(0.8, Math.min(2.2, speedVariation * pitchVariation))
      audio.play().catch(() => {})
    })
    return () => {
      cancelled = true
    }
  }, [utterance, muted])

  const badge = BADGES[mood]
  const isLarge = size === "lg"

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
        .chad-breathe {
          animation: chad-breathe 4s ease-in-out infinite;
        }
        .chad-glance {
          animation: chad-glance 2.5s ease-in-out infinite;
        }
      `}</style>

      <div
        className={`${
          isLarge ? "w-48 h-48 md:w-56 md:h-56 border-4" : "w-9 h-9 border-2"
        } rounded-full overflow-hidden bg-black shadow-lg border-white transition-all duration-700 ${MOOD_STYLES[mood]}`}
      >
        <img
          src="/chad.png"
          alt="Chad"
          className={`w-full h-full object-cover ${isTyping && mood !== "away" ? "chad-glance" : ""}`}
        />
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
