import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { formatDuration } from '../lib/constants.ts';

interface VoiceNotePlayerProps {
  mediaUrl?: string;
  durationSec?: number;
  isMine: boolean;
}

const SPEEDS = [1, 1.5, 2] as const;
const BAR_HEIGHTS = [
  32, 60, 44, 88, 70, 38, 94, 52, 76, 40, 84, 66, 46, 92, 58, 72, 34, 80, 62,
  48,
];

export function VoiceNotePlayer({
  mediaUrl,
  durationSec = 18,
  isMine,
}: VoiceNotePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const speed = SPEEDS[speedIdx];

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  useEffect(() => {
    if (!playing || mediaUrl) return;
    const interval = setInterval(() => {
      setElapsed((prev) => {
        const next = prev + 0.25 * speed;
        if (next >= durationSec) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
    }, 250);
    return () => clearInterval(interval);
  }, [playing, mediaUrl, speed, durationSec]);

  const togglePlay = () => {
    if (mediaUrl && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        audioRef.current.playbackRate = speed;
        audioRef.current
          .play()
          .then(() => setPlaying(true))
          .catch(() => setPlaying(true));
      }
    } else {
      setPlaying((p) => !p);
    }
  };

  const cycleSpeed = () => {
    setSpeedIdx((i) => (i + 1) % SPEEDS.length);
  };

  const progress = Math.min(1, elapsed / Math.max(1, durationSec));

  return (
    <div className="flex items-center gap-2.5 min-w-[215px] max-w-[280px] py-0.5">
      {mediaUrl && (
        <audio
          ref={audioRef}
          src={mediaUrl}
          preload="metadata"
          onTimeUpdate={(e) => setElapsed(e.currentTarget.currentTime)}
          onEnded={() => {
            setPlaying(false);
            setElapsed(0);
          }}
        />
      )}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? 'Pause' : 'Lire la note vocale'}
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
          isMine
            ? 'bg-white/20 hover:bg-white/30 text-white'
            : 'bg-[#00B8FF]/20 hover:bg-[#00B8FF]/30 text-[#00B8FF]'
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      <div className="flex-1 flex flex-col gap-1.5">
        <div className="flex items-center gap-[2px] h-7">
          {BAR_HEIGHTS.map((h, i) => {
            const ratio = i / BAR_HEIGHTS.length;
            const active = ratio <= progress;
            return (
              <span
                key={i}
                className={`flex-1 rounded-full transition-colors ${
                  active
                    ? isMine
                      ? 'bg-white'
                      : 'bg-[#00B8FF]'
                    : isMine
                    ? 'bg-white/35'
                    : 'bg-sky-300/25'
                }`}
                style={{
                  height: `${h}%`,
                  transform:
                    playing && active ? 'scaleY(1.06)' : 'scaleY(1)',
                }}
              />
            );
          })}
        </div>
        <div className="flex items-center justify-between text-[11px] tabular-nums opacity-85">
          <span>
            {formatDuration(playing || elapsed > 0 ? elapsed : durationSec)}
          </span>
          <button
            type="button"
            onClick={cycleSpeed}
            title="Changer la vitesse de lecture"
            className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold transition-colors cursor-pointer ${
              isMine
                ? 'bg-white/20 hover:bg-white/30 text-white'
                : 'bg-[#00B8FF]/18 hover:bg-[#00B8FF]/30 text-sky-200'
            }`}
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
}
