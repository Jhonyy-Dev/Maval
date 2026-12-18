import { useEffect, useRef } from 'react';
import { mountBot, type BotState } from '../engine/bot';

export function BotAvatar({ state = 'idle', level = 1 }: { state?: BotState; level?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const bot = useRef<ReturnType<typeof mountBot> | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const b = mountBot(ref.current);
    bot.current = b;
    return () => b.destroy();
  }, []);
  useEffect(() => {
    bot.current?.setState(state, level);
  }, [state, level]);
  return <canvas ref={ref} aria-hidden="true" />;
}
