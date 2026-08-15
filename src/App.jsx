import { useCallback, useEffect, useRef, useState } from "react";

const FRAME_COUNT = 6;
const PLAYBACK_OFFSETS = [0, 1, 3, 5];
const FRAME_INTERVAL = 90;
const PLAYBACK_DURATION = PLAYBACK_OFFSETS.length * FRAME_INTERVAL;
const FRAME_SOURCES = Array.from(
  { length: FRAME_COUNT },
  (_, index) => `/frames/frame-${String(index + 1).padStart(2, "0")}.webp`,
);
let framePreparationPromise = null;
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

async function prepareFrameSequence(sources) {
  for (const source of sources) {
    await loadAndDecodeFrame(source);
  }
}

function useFramePreparation(sources) {
  const [loadState, setLoadState] = useState({
    status: "idle",
    error: "",
  });
  const mountedRef = useRef(false);

  const prepare = useCallback(() => {
    if (!framePreparationPromise) {
      framePreparationPromise = prepareFrameSequence(sources);
    }

    setLoadState((current) =>
      current.status === "ready"
        ? current
        : { status: "loading", error: "" },
    );

    framePreparationPromise
      .then(() => {
        if (mountedRef.current) {
          setLoadState({ status: "ready", error: "" });
        }
      })
      .catch((error) => {
        framePreparationPromise = null;
        if (mountedRef.current) {
          setLoadState({ status: "error", error: error.message });
        }
      });

    return framePreparationPromise;
  }, [sources]);

  useEffect(() => {
    mountedRef.current = true;
    prepare();

    return () => {
      mountedRef.current = false;
    };
  }, [prepare]);

  return { ...loadState, prepare };
}

function CharacterStand({
  character,
  index,
  isFocused,
  isReady,
  onActivate,
  onDeactivate,
  onPrepare,
}) {
  const [playState, setPlayState] = useState("idle");
  const startFrameRef = useRef(null);

  const playbackFrames = PLAYBACK_OFFSETS.map((offset) =>
    wrapFrame(character.posterFrame + offset * character.direction),
  );

  const clearPlayback = useCallback(() => {
    if (startFrameRef.current !== null) {
      window.cancelAnimationFrame(startFrameRef.current);
      startFrameRef.current = null;
    }
  }, []);

  const reset = useCallback(() => {
    clearPlayback();
    setPlayState("idle");
  }, [clearPlayback]);

  const play = useCallback(() => {
    if (!isReady || playState !== "idle") {
      return;
    }

    clearPlayback();
    startFrameRef.current = window.requestAnimationFrame(() => {
      startFrameRef.current = window.requestAnimationFrame(() => {
        startFrameRef.current = null;
        setPlayState("playing");
      });
    });
  }, [clearPlayback, isReady, playState]);

  useEffect(() => clearPlayback, [clearPlayback]);

  useEffect(() => {
    if (isFocused && isReady && playState === "idle") {
      play();
    }
  }, [isFocused, isReady, play, playState]);

  const activate = useCallback(
    () => {
      if (!isFocused) {
        onActivate(index);
      }

      if (!isReady) {
        onPrepare();
      }
    },
    [index, isFocused, isReady, onActivate, onPrepare],
  );

  const deactivate = useCallback(() => {
    reset();
    onDeactivate(index);
  }, [index, onDeactivate, reset]);

  const toggle = useCallback(
    () => {
      if (isFocused) {
        deactivate();
        return;
      }

      activate();
    },
    [activate, deactivate, isFocused],
  );

  const handleKeyDown = useCallback(
    (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    },
    [toggle],
  );

  const statusText =
    isFocused && !isReady
      ? "正在载入剑式"
      : {
          idle: "点击 · 入云观剑",
          playing: "流云 · 演武中",
        }[playState];

  return (
    <article
      aria-label={`${character.name}，${character.title}。点击播放一次动画`}
      aria-pressed={isFocused}
      className={`character-slot ${isFocused ? "is-active" : ""}`}
      onBlur={deactivate}
      onClick={toggle}
      onKeyDown={handleKeyDown}
      role="button"
      tabIndex={0}
    >
      <div
        className={`character-card is-${playState}`}
        style={{
          "--frame-duration": `${FRAME_INTERVAL}ms`,
          "--playback-duration": `${PLAYBACK_DURATION}ms`,
        }}
      >
        <div
          aria-label={`${character.name}角色立绘`}
          className="frame-stack"
          role="img"
        >
          {(isFocused && playState === "playing"
            ? playbackFrames.map((sourceIndex, frameOrder) => ({
                frameOrder,
                source: FRAME_SOURCES[sourceIndex],
                sourceIndex,
              }))
            : [
                {
                  frameOrder: 0,
                  source: FRAME_SOURCES[character.posterFrame],
                  sourceIndex: character.posterFrame,
                },
              ]
          ).map(({ frameOrder, source, sourceIndex }) => (
            <img
              alt=""
              aria-hidden="true"
              className={`character-image ${
                playState === "playing" ? "is-sequence-frame" : "is-current"
              }`}
              decoding="async"
              draggable="false"
              fetchPriority={index === 0 ? "high" : "low"}
              height="768"
              key={source}
              loading={index === 0 ? "eager" : "lazy"}
              src={source}
              style={{
                "--frame-order": frameOrder,
                animationDelay: `${frameOrder * FRAME_INTERVAL}ms`,
              }}
              width="576"
            />
          ))}
        </div>

        <div className="card-shade" />
        <div className="card-corner card-corner-top" />
        <div className="card-corner card-corner-bottom" />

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
    </article>
  );
}

function App() {
  const { status, error, prepare } = useFramePreparation(FRAME_SOURCES);
  const [activeIndex, setActiveIndex] = useState(null);
  const isReady = status === "ready";
  const activateStand = useCallback((index) => setActiveIndex(index), []);
  const deactivateStand = useCallback((index) => {
    setActiveIndex((current) => (current === index ? null : current));
  }, []);

  return (
    <main
      className={`gallery-page ${activeIndex !== null ? "has-selection" : ""}`}
    >
      <div className="mist mist-left" />
      <div className="mist mist-right" />
      <div
        aria-hidden="true"
        className={`focus-backdrop ${
          activeIndex !== null ? "is-visible" : ""
        }`}
      />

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
        className={`character-grid ${
          activeIndex !== null ? "has-active" : ""
        }`}
        aria-label="角色展位"
      >
        {CHARACTERS.map((character, index) => (
          <CharacterStand
            character={character}
            index={index}
            isFocused={activeIndex === index}
            isReady={isReady}
            key={character.name}
            onActivate={activateStand}
            onDeactivate={deactivateStand}
            onPrepare={prepare}
          />
        ))}
      </section>

      <footer className="gallery-footer">
        <span>SCROLL TO EXPLORE</span>
        <div>
          <i />
          <i />
          <i />
        </div>
        <span>FRAME SEQUENCE · 04</span>
      </footer>

      {status === "error" && (
        <div className="frame-error" role="alert">
          动画帧加载失败，静态角色仍可浏览：{error}
        </div>
      )}
    </main>
  );
}

export default App;
