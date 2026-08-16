import {
  memo,
  startTransition,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

const FRAME_COUNT = 6;
const PLAYBACK_OFFSETS = [0, 1, 3, 5];
const FRAME_INTERVAL = 90;
const PLAYBACK_DURATION = PLAYBACK_OFFSETS.length * FRAME_INTERVAL;
const EXIT_DURATION = 480;
const FRAME_SOURCES = Array.from(
  { length: FRAME_COUNT },
  (_, index) =>
    `${import.meta.env.BASE_URL}frames/frame-${String(index + 1).padStart(2, "0")}.webp`,
);
const decodedFrameCache = new Map();

const CHARACTERS = [
  {
    name: "凌霄",
    title: "霜刃游侠",
    inscription: "剑起云深处",
    posterFrame: 0,
    direction: 1,
  },
  {
    name: "逐风",
    title: "青崖剑客",
    inscription: "风过不留痕",
    posterFrame: 2,
    direction: 1,
  },
  {
    name: "沧澜",
    title: "云海执剑",
    inscription: "一刃照山河",
    posterFrame: 3,
    direction: -1,
  },
  {
    name: "归尘",
    title: "白衣行者",
    inscription: "归鞘听松声",
    posterFrame: 5,
    direction: -1,
  },
];

function wrapFrame(index) {
  return (index + FRAME_COUNT) % FRAME_COUNT;
}

function loadAndDecodeFrame(source) {
  const cachedFrame = decodedFrameCache.get(source);
  if (cachedFrame) {
    return cachedFrame;
  }

  const framePromise = new Promise((resolve, reject) => {
    const image = new Image();

    image.onload = async () => {
      try {
        await image.decode();
        resolve(image);
      } catch {
        decodedFrameCache.delete(source);
        reject(new Error(`无法解码图片：${source}`));
      }
    };
    image.onerror = () => {
      decodedFrameCache.delete(source);
      reject(new Error(`无法加载图片：${source}`));
    };
    image.decoding = "async";
    image.src = source;
  });

  decodedFrameCache.set(source, framePromise);
  return framePromise;
}

function useFramePreparation(sources) {
  const [error, setError] = useState("");
  const mountedRef = useRef(false);

  const prepare = useCallback((frameIndexes) => {
    const frameSources = frameIndexes.map((frameIndex) => sources[frameIndex]);
    const preparationPromise = Promise.all(frameSources.map(loadAndDecodeFrame));
    return preparationPromise.catch((loadError) => {
      if (mountedRef.current) {
        setError(loadError.message);
      }
      throw loadError;
    });
  }, [sources]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, [prepare]);

  return { error, prepare };
}

const CharacterCard = memo(function CharacterCard({
  character,
  index,
  playState,
  frameIndex,
}) {
  const statusText =
    playState === "loading"
      ? "正在载入剑式"
      : {
          idle: "点击 · 入云观剑",
          playing: "流云 · 演武中",
          complete: "一式已毕",
        }[playState];

  return (
    <div
      className={`character-card is-${playState}`}
      style={{ "--playback-duration": `${PLAYBACK_DURATION}ms` }}
    >
      <div
        aria-label={`${character.name}角色立绘`}
        className="frame-stack"
        role="img"
      >
        <img
          alt=""
          aria-hidden="true"
          className="character-image is-current"
          decoding="async"
          draggable="false"
          fetchPriority={playState === "idle" && index !== 0 ? "low" : "high"}
          height="768"
          loading={playState === "idle" && index !== 0 ? "lazy" : "eager"}
          src={FRAME_SOURCES[frameIndex]}
          width="576"
        />
      </div>

      <div className="card-shade" />
      <div className="card-index">
        <span>CHARACTER</span>
        <strong>{String(index + 1).padStart(2, "0")}</strong>
      </div>

      <div className="character-copy">
        <div className="character-title">
          <span>{character.title}</span>
          <h2>{character.name}</h2>
        </div>
        <p>{character.inscription}</p>
      </div>

      <div className="playback-status">
        <div className="frame-dots" aria-hidden="true">
          {PLAYBACK_OFFSETS.map((offset, dotIndex) => (
            <i
              className={
                playState === "idle" && dotIndex === 0 ? "is-current" : ""
              }
              key={offset}
              style={{ animationDelay: `${dotIndex * FRAME_INTERVAL}ms` }}
            />
          ))}
        </div>
        <span>{statusText}</span>
      </div>
    </div>
  );
});

const CharacterStand = memo(function CharacterStand({
  character,
  index,
  onActivate,
  onWarm,
}) {
  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onActivate(index, event.currentTarget);
      }
    },
    [index, onActivate],
  );

  return (
    <article
      aria-label={`${character.name}，${character.title}。点击播放一次动画`}
      className="character-slot"
      onClick={(event) => onActivate(index, event.currentTarget)}
      onKeyDown={handleKeyDown}
      onFocus={() => onWarm(index)}
      onPointerEnter={() => onWarm(index)}
      role="button"
      tabIndex={0}
    >
      <CharacterCard
        character={character}
        frameIndex={character.posterFrame}
        index={index}
        playState="idle"
      />
    </article>
  );
});

function CharacterOverlay({
  character,
  index,
  isExiting,
  onClose,
  onPrepare,
}) {
  const [playState, setPlayState] = useState("loading");
  const [showBackdrop, setShowBackdrop] = useState(false);
  const animationFrameIdsRef = useRef([]);
  const playbackTimerIdsRef = useRef([]);
  const [currentFrame, setCurrentFrame] = useState(character.posterFrame);

  useEffect(() => {
    if (isExiting) {
      return undefined;
    }

    let isCancelled = false;
    const playbackFrames = PLAYBACK_OFFSETS.map((offset) =>
      wrapFrame(character.posterFrame + offset * character.direction),
    );

    // Decode is a best-effort cache warm-up; never make an interaction wait for it.
    onPrepare(playbackFrames).catch(() => {});

    const firstFrameId = window.requestAnimationFrame(() => {
      const secondFrameId = window.requestAnimationFrame(() => {
        if (isCancelled) {
          return;
        }

        setShowBackdrop(true);
        setPlayState("playing");
        playbackTimerIdsRef.current = playbackFrames.slice(1).map(
          (frameIndex, frameOrder) =>
            window.setTimeout(
              () => setCurrentFrame(frameIndex),
              (frameOrder + 1) * FRAME_INTERVAL,
            ),
        );
        playbackTimerIdsRef.current.push(
          window.setTimeout(
            () => setPlayState("complete"),
            PLAYBACK_DURATION,
          ),
        );
        animationFrameIdsRef.current = [];
      });
      animationFrameIdsRef.current = [secondFrameId];
    });
    animationFrameIdsRef.current = [firstFrameId];

    return () => {
      isCancelled = true;
      for (const frameId of animationFrameIdsRef.current) {
        window.cancelAnimationFrame(frameId);
      }
      for (const timerId of playbackTimerIdsRef.current) {
        window.clearTimeout(timerId);
      }
      animationFrameIdsRef.current = [];
      playbackTimerIdsRef.current = [];
    };
  }, [
    character.direction,
    character.posterFrame,
    isExiting,
    onPrepare,
  ]);

  return (
    <>
      {showBackdrop && !isExiting && (
        <div
          aria-label="点击云景关闭演武"
          className="focus-backdrop is-visible"
          onClick={onClose}
          role="button"
          tabIndex={0}
        />
      )}
      <article
        aria-label={`${character.name}演武弹层`}
        className={`character-overlay ${
          isExiting ? "is-exiting" : ""
        } ${playState === "idle" || playState === "loading" ? "is-preparing" : ""}`}
        onClick={(event) => event.stopPropagation()}
      >
        <CharacterCard
          character={character}
          frameIndex={currentFrame}
          index={index}
          playState={playState}
        />
      </article>
    </>
  );
}

function App() {
  const { error, prepare } = useFramePreparation(FRAME_SOURCES);
  const [activeIndex, setActiveIndex] = useState(null);
  const [exitingIndex, setExitingIndex] = useState(null);
  const activeIndexRef = useRef(null);
  const exitingIndexRef = useRef(null);
  const activatingSlotRef = useRef(null);
  const activationFrameRef = useRef(null);
  const activationTimerRef = useRef(null);
  const exitTimerRef = useRef(null);
  activeIndexRef.current = activeIndex;
  exitingIndexRef.current = exitingIndex;

  const clearPendingActivation = useCallback(() => {
    if (activationFrameRef.current !== null) {
      window.cancelAnimationFrame(activationFrameRef.current);
    }
    if (activationTimerRef.current !== null) {
      window.clearTimeout(activationTimerRef.current);
    }
    if (activatingSlotRef.current) {
      activatingSlotRef.current.classList.remove("is-activating");
      activatingSlotRef.current.removeAttribute("aria-busy");
      activatingSlotRef.current.style.removeProperty("opacity");
    }
    activatingSlotRef.current = null;
    activationFrameRef.current = null;
    activationTimerRef.current = null;
  }, []);

  const warmStand = useCallback((index) => {
    const character = CHARACTERS[index];
    const frameIndexes = PLAYBACK_OFFSETS.map((offset) =>
      wrapFrame(character.posterFrame + offset * character.direction),
    );
    prepare(frameIndexes).catch(() => {});
  }, [prepare]);

  const activateStand = useCallback((index, slot) => {
    if (
      activeIndexRef.current !== null ||
      exitingIndexRef.current !== null ||
      activatingSlotRef.current
    ) {
      return;
    }

    activatingSlotRef.current = slot;
    slot.classList.add("is-activating");
    slot.setAttribute("aria-busy", "true");
    slot.style.opacity = "0.84";
    activeIndexRef.current = index;
    activationFrameRef.current = window.requestAnimationFrame(() => {
      activationTimerRef.current = window.setTimeout(() => {
        clearPendingActivation();
        startTransition(() => setActiveIndex(index));
      }, 0);
    });
  }, [clearPendingActivation]);

  const deactivateStand = useCallback((index) => {
    if (activeIndexRef.current === index && exitingIndexRef.current === null) {
      exitingIndexRef.current = index;
      setExitingIndex(index);
    }
  }, []);

  useEffect(() => clearPendingActivation, [clearPendingActivation]);

  useEffect(() => {
    if (exitingIndex === null) {
      return undefined;
    }

    exitTimerRef.current = window.setTimeout(() => {
      activeIndexRef.current = null;
      exitingIndexRef.current = null;
      setActiveIndex(null);
      setExitingIndex(null);
      exitTimerRef.current = null;
    }, EXIT_DURATION);

    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [exitingIndex]);

  return (
    <main className="gallery-page">
      <div className="mist mist-left" />
      <div className="mist mist-right" />

      <header className="gallery-header">
        <div className="brand">
          <span className="brand-seal">影</span>
          <div>
            <strong>剑影录</strong>
            <small>TALES OF THE SWORD</small>
          </div>
        </div>

        <div className="intro">
          <span>四方剑客 · 一念入画</span>
          <h1>择一人，观一式</h1>
        </div>

        <div className="instruction">
          <i />
          <span>点击角色展位<br />播放一次剑式</span>
        </div>
      </header>

      <section
        className="character-grid"
        aria-label="角色展位"
      >
        {CHARACTERS.map((character, index) => (
          <CharacterStand
            character={character}
            index={index}
            key={character.name}
            onActivate={activateStand}
            onWarm={warmStand}
          />
        ))}
      </section>

      {activeIndex !== null && (
        <CharacterOverlay
          character={CHARACTERS[activeIndex]}
          index={activeIndex}
          isExiting={exitingIndex === activeIndex}
          onClose={() => deactivateStand(activeIndex)}
          onPrepare={prepare}
        />
      )}

      <footer className="gallery-footer">
        <span>SCROLL TO EXPLORE</span>
        <div>
          <i />
          <i />
          <i />
        </div>
        <span>FRAME SEQUENCE · 04</span>
      </footer>

      {error && (
        <div className="frame-error" role="alert">
          动画帧加载失败，静态角色仍可浏览：{error}
        </div>
      )}
    </main>
  );
}

export default App;
