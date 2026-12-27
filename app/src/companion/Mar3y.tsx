// Mar3y, his art and his timing come from Dawsha (MIT, same author).
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import "./companion.css";
import { useOnScreen, useReducedMotion } from "./hooks";
import { createPlayer } from "./player";
import { followPointer, lookToward } from "./pointer";
import { mar3y } from "./drawing";
import { clamp } from "./pose";
import { TreatMenu } from "./TreatMenu";
import { characterName, menuName } from "./words";
import type { Language, Mood, Pose, TreatId } from "./types";

export interface Mar3yProps {
  readonly mood: Mood;
  readonly size: number;
  readonly language: Language;
  /** Off where a menu has no room to open. */
  readonly menu?: boolean;
  /** Shows a menu elsewhere instead of ours; call `give` with what was chosen. */
  readonly onMenu?: (give: (treat: TreatId) => void) => void;
}

/** When the hearts come after something is given, and how long they are in the air. */
const HEARTS_AFTER = { pet: 0, treat: 2200 } as const;
const HEARTS_FOR = 1400;

export function Mar3y({ mood, size, language, menu = true, onMenu }: Mar3yProps) {
  const root = useRef<HTMLDivElement>(null);
  const art = useRef<SVGGElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const character = useRef<HTMLButtonElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [hearts, setHearts] = useState<{ readonly key: number; readonly delay: number } | null>(null);
  const menuId = useId();
  const still = useReducedMotion();
  const active = useOnScreen(root, Boolean(onMenu));

  // The painter reads the latest props without the player being made again.
  const look = useRef({ mood, size });
  const [player] = useState(() =>
    createPlayer((pose: Pose) => {
      const now = look.current;
      if (art.current) art.current.innerHTML = mar3y(now.mood, pose, now.size / 128);
    }),
  );

  useLayoutEffect(() => {
    look.current = { mood, size };
    player.update({ mood, still, active });
  }, [player, mood, size, still, active]);

  useEffect(() => () => player.stop(), [player]);

  const hop = useCallback(() => {
    if (still || typeof body.current?.animate !== "function") return;
    body.current.animate(
      [
        { translate: "0 0", easing: "cubic-bezier(.33,.66,.66,1)" },
        { translate: "0 -17%", easing: "cubic-bezier(.33,0,.66,.33)" },
        { translate: "0 0" },
      ],
      { duration: 444 },
    );
  }, [still]);

  const previousMood = useRef(mood);
  useEffect(() => {
    if (previousMood.current !== "waiting" && mood === "waiting") hop();
    previousMood.current = mood;
  }, [mood, hop]);

  useEffect(() => {
    if (still || !active) return;
    return followPointer((x, y) => {
      const node = root.current;
      if (!node) return;
      const box = node.getBoundingClientRect();
      const [lx, ly] = lookToward(x - box.left - box.width / 2, y - box.top - box.height / 2);
      node.style.setProperty("--cc-lx", `${clamp(lx, -3.8, 3.8).toFixed(2)}px`);
      node.style.setProperty("--cc-ly", `${ly.toFixed(2)}px`);
    });
  }, [still, active]);

  useEffect(() => {
    if (!hearts) return;
    const timer = setTimeout(() => setHearts(null), hearts.delay + HEARTS_FOR);
    return () => clearTimeout(timer);
  }, [hearts]);

  const cheer = (delay: number) => {
    if (!still) setHearts((last) => ({ key: (last?.key ?? 0) + 1, delay }));
  };

  const pet = () => {
    hop();
    cheer(HEARTS_AFTER.pet);
    player.play("belly");
  };

  const give = (treat: TreatId) => {
    close(true);
    cheer(HEARTS_AFTER.treat);
    player.play(treat);
  };

  const open = (from: HTMLButtonElement | null) => {
    if (onMenu) return onMenu(give);
    opener.current = from;
    setMenuOpen(true);
  };

  const close = useCallback((refocus: boolean) => {
    setMenuOpen(false);
    if (refocus) opener.current?.focus();
  }, []);

  const menuKeys = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!menu) return;
    if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
    event.preventDefault();
    open(event.currentTarget);
  };

  return (
    <div
      ref={root}
      className="cc-companion"
      dir={language === "ar" ? "rtl" : "ltr"}
      lang={language}
      data-mood={mood}
      data-still={still || undefined}
      data-paused={!active || undefined}
      style={{ "--cc-size": `${size}px` } as CSSProperties}
    >
      <span className="cc-shadow" aria-hidden="true" />
      <button
        ref={character}
        type="button"
        className="cc-character"
        aria-label={characterName(mood, language)}
        onClick={pet}
        onKeyDown={menuKeys}
        onContextMenu={(event) => {
          event.preventDefault();
          if (menu) open(character.current);
        }}
      >
        <span ref={body} className="cc-hop">
          <span className="cc-breath">
            <svg viewBox="0 0 128 128" width={size} height={size} aria-hidden="true" focusable="false">
              <g ref={art} />
            </svg>
          </span>
        </span>
      </button>
      {hearts && (
        <span key={hearts.key} className="cc-hearts" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ animationDelay: `${hearts.delay + i * 110}ms` }}>
              ♥
            </span>
          ))}
        </span>
      )}
      {menu && !onMenu && <button
        ref={more}
        type="button"
        className="cc-more"
        aria-label={menuName(language)}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? menuId : undefined}
        onClick={() => (menuOpen ? close(false) : open(more.current))}
        onKeyDown={menuKeys}
      >
        <span aria-hidden="true">⋯</span>
      </button>}
      {menuOpen && (
        <TreatMenu id={menuId} language={language} onPick={give} onClose={close} />
      )}
    </div>
  );
}
