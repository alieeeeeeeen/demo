import {
  memo,
  useCallback,
  useEffect,
  useRef,
} from "react";

const PLAYBACK_OFFSETS = [0, 1];
const PLAYBACK_FPS = 60;
const PLAYBACK_DURATION = 800;
const PLAYBACK_FRAME_COUNT = Math.round(
  (PLAYBACK_DURATION / 1000) * PLAYBACK_FPS,
);
const TRANSITION_START_INDEX = 34;
const TRANSITION_FRAME_COUNT = 10;
const CANVAS_WIDTH = 958;
const CANVAS_HEIGHT = 1220;
const EXIT_DURATION = 480;
const BACKGROUND_SOURCE = `${import.meta.env.BASE_URL}img/bg.png`;
const CARD_IMAGE_SOURCE = `${import.meta.env.BASE_URL}img/one.jpg`;
const FRAME_SOURCES = [
  `${import.meta.env.BASE_URL}img/frame-01.png`,
  `${import.meta.env.BASE_URL}img/frame-02.png`,
];
const decodedFrameCache = new Map();
let composedFramesPromise = null;

const CHARACTERS = [
  {
    name: "凌霄",
    title: "霜刃游侠",
    inscription: "剑起云深处",
  },
  {
    name: "逐风",
    title: "青崖剑客",
    inscription: "风过不留痕",
  },
  {
    name: "沧澜",
    title: "云海执剑",
    inscription: "一刃照山河",
  },
  {
    name: "归尘",
    title: "白衣行者",
    inscription: "归鞘听松声",
  },
];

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

function createCanvasSurface() {
  const canvas =
    typeof OffscreenCanvas === "function"
      ? new OffscreenCanvas(CANVAS_WIDTH, CANVAS_HEIGHT)
      : document.createElement("canvas");
  canvas.width = CANVAS_WIDTH;
  canvas.height = CANVAS_HEIGHT;
  return canvas;
}

function removeConnectedWhiteBackground(image) {
  const canvas = createCanvasSurface();
  const context = canvas.getContext("2d", { alpha: true, willReadFrequently: true });
  context.drawImage(image, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const imageData = context.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  const { data } = imageData;
  const visited = new Uint8Array(CANVAS_WIDTH * CANVAS_HEIGHT);
  const queue = new Uint32Array(CANVAS_WIDTH * CANVAS_HEIGHT);
  let queueStart = 0;
  let queueEnd = 0;

  const enqueueWhitePixel = (pixelIndex) => {
    if (visited[pixelIndex]) {
      return;
    }

    const dataIndex = pixelIndex * 4;
    const isNearWhite =
      data[dataIndex] >= 238 &&
      data[dataIndex + 1] >= 238 &&
      data[dataIndex + 2] >= 238;
    if (!isNearWhite) {
      return;
    }

    visited[pixelIndex] = 1;
    queue[queueEnd] = pixelIndex;
    queueEnd += 1;
  };

  for (let x = 0; x < CANVAS_WIDTH; x += 1) {
    enqueueWhitePixel(x);
    enqueueWhitePixel((CANVAS_HEIGHT - 1) * CANVAS_WIDTH + x);
  }
  for (let y = 0; y < CANVAS_HEIGHT; y += 1) {
    enqueueWhitePixel(y * CANVAS_WIDTH);
    enqueueWhitePixel(y * CANVAS_WIDTH + CANVAS_WIDTH - 1);
  }

  while (queueStart < queueEnd) {
    const pixelIndex = queue[queueStart];
    queueStart += 1;
    data[pixelIndex * 4 + 3] = 0;

    const x = pixelIndex % CANVAS_WIDTH;
    const y = Math.floor(pixelIndex / CANVAS_WIDTH);
    if (x > 0) enqueueWhitePixel(pixelIndex - 1);
    if (x < CANVAS_WIDTH - 1) enqueueWhitePixel(pixelIndex + 1);
    if (y > 0) enqueueWhitePixel(pixelIndex - CANVAS_WIDTH);
    if (y < CANVAS_HEIGHT - 1) enqueueWhitePixel(pixelIndex + CANVAS_WIDTH);
  }

  context.putImageData(imageData, 0, 0);
  return canvas;
}

function composeFrame(image) {
  return removeConnectedWhiteBackground(image);
}

function composeTransitionFrames(firstFrame, secondFrame) {
  return Array.from({ length: TRANSITION_FRAME_COUNT }, (_, index) => {
    const canvas = createCanvasSurface();
    const context = canvas.getContext("2d", { alpha: true });
    const progress = (index + 1) / (TRANSITION_FRAME_COUNT + 1);
    const easedProgress = (1 - Math.cos(Math.PI * progress)) / 2;

    context.drawImage(firstFrame, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    context.globalAlpha = easedProgress;
    context.drawImage(secondFrame, 0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    context.globalAlpha = 1;
    return canvas;
  });
}

function prepareComposedFrames() {
  if (!composedFramesPromise) {
    composedFramesPromise = Promise.all(FRAME_SOURCES.map(loadAndDecodeFrame))
      .then((images) => {
        const [firstFrame, secondFrame] = images.map(composeFrame);
        return [
          firstFrame,
          ...composeTransitionFrames(firstFrame, secondFrame),
          secondFrame,
        ];
      })
      .catch((error) => {
        composedFramesPromise = null;
        throw error;
      });
  }

  return composedFramesPromise;
}

function useImageCache() {
  const prepare = useCallback(() => {
    return prepareComposedFrames();
  }, []);

  useEffect(() => {
    const warmCache = () => prepare().catch(() => {});
    let warmupId;

    if ("requestIdleCallback" in window) {
      warmupId = window.requestIdleCallback(warmCache, { timeout: 1500 });
    } else {
      warmupId = window.setTimeout(warmCache, 500);
    }

    return () => {
      if ("cancelIdleCallback" in window) {
        window.cancelIdleCallback(warmupId);
      } else {
        window.clearTimeout(warmupId);
      }
    };
  }, [prepare]);

  return prepare;
}

const CharacterCard = memo(function CharacterCard({
  character,
  index,
  playState,
  cardRef,
  canvasRef,
  useCanvas = false,
}) {
  return (
    <div
      className={`character-card is-${playState}`}
      ref={cardRef}
      style={{ "--playback-duration": `${PLAYBACK_DURATION}ms` }}
    >
      <div
        aria-label={`${character.name}角色立绘`}
        className="frame-stack"
        role="img"
      >
        {!useCanvas && (
          <img
            alt=""
            aria-hidden="true"
            className="character-background"
            decoding="async"
            draggable="false"
            src={BACKGROUND_SOURCE}
          />
        )}
        {useCanvas ? (
          <canvas
            aria-hidden="true"
            className="character-canvas"
            height={CANVAS_HEIGHT}
            ref={canvasRef}
            width={CANVAS_WIDTH}
          />
        ) : (
          <img
            alt=""
            aria-hidden="true"
            className="character-image character-frame-first"
            decoding="async"
            draggable="false"
            fetchPriority={playState === "idle" && index !== 0 ? "low" : "high"}
            height="1220"
            loading={playState === "idle" && index !== 0 ? "lazy" : "eager"}
            src={CARD_IMAGE_SOURCE}
            width="958"
          />
        )}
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
      onFocus={onWarm}
      onPointerEnter={onWarm}
      role="button"
      tabIndex={0}
    >
      <CharacterCard
        character={character}
        index={index}
        playState="idle"
      />
    </article>
  );
});

const CharacterOverlay = memo(function CharacterOverlay({
  backdropRef,
  cardRef,
  canvasRef,
  overlayRef,
  onClose,
}) {
  const character = CHARACTERS[0];
  return (
    <>
      <div
        aria-label="点击云景关闭演武"
        className="focus-backdrop"
        hidden
        onClick={onClose}
        ref={backdropRef}
        role="button"
        tabIndex={0}
      />
      <article
        aria-label={`${character.name}演武弹层`}
        className="character-overlay is-preparing"
        hidden
        onClick={(event) => event.stopPropagation()}
        ref={overlayRef}
      >
        <CharacterCard
          cardRef={cardRef}
          canvasRef={canvasRef}
          character={character}
          index={0}
          playState="loading"
          useCanvas
        />
      </article>
    </>
  );
});

function App() {
  const prepare = useImageCache();
  const activeIndexRef = useRef(null);
  const activatingSlotRef = useRef(null);
  const animationFrameIdsRef = useRef([]);
  const backdropRef = useRef(null);
  const canvasRef = useRef(null);
  const overlayCardRef = useRef(null);
  const overlayRef = useRef(null);
  const exitTimerRef = useRef(null);

  const clearAnimationFrames = useCallback(() => {
    for (const frameId of animationFrameIdsRef.current) {
      window.cancelAnimationFrame(frameId);
    }
    animationFrameIdsRef.current = [];
  }, []);

  const clearActivatingSlot = useCallback(() => {
    if (activatingSlotRef.current) {
      activatingSlotRef.current.classList.remove("is-activating");
      activatingSlotRef.current.removeAttribute("aria-busy");
      activatingSlotRef.current.style.removeProperty("opacity");
    }
    activatingSlotRef.current = null;
  }, []);

  const warmStand = useCallback(() => {
    prepare().catch(() => {});
  }, [prepare]);

  const drawCanvasFrame = useCallback((context, frame) => {
    context.globalCompositeOperation = "copy";
    context.drawImage(frame, 0, 0, context.canvas.width, context.canvas.height);
  }, []);

  const playCanvasSequence = useCallback((frames) => {
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d", { alpha: true });
    const frameDuration = 1000 / PLAYBACK_FPS;
    const startedAt = performance.now();
    let lastDrawnImage = 0;

    const render = (timestamp) => {
      const frameIndex = Math.min(
        Math.floor((timestamp - startedAt) / frameDuration),
        PLAYBACK_FRAME_COUNT - 1,
      );

      const transitionEndIndex =
        TRANSITION_START_INDEX + TRANSITION_FRAME_COUNT;
      const imageIndex =
        frameIndex < TRANSITION_START_INDEX
          ? 0
          : frameIndex < transitionEndIndex
            ? frameIndex - TRANSITION_START_INDEX + 1
            : frames.length - 1;
      if (imageIndex !== lastDrawnImage) {
        drawCanvasFrame(context, frames[imageIndex]);
        lastDrawnImage = imageIndex;
      }

      if (frameIndex < PLAYBACK_FRAME_COUNT - 1) {
        animationFrameIdsRef.current = [window.requestAnimationFrame(render)];
        return;
      }

      overlayCardRef.current.className = "character-card is-complete";
      animationFrameIdsRef.current = [];
    };

    animationFrameIdsRef.current = [window.requestAnimationFrame(render)];
  }, [drawCanvasFrame]);

  const activateStand = useCallback((index, slot) => {
    if (
      activeIndexRef.current !== null ||
      activatingSlotRef.current
    ) {
      return;
    }

    activatingSlotRef.current = slot;
    slot.classList.add("is-activating");
    slot.setAttribute("aria-busy", "true");
    slot.style.opacity = "0.84";
    activeIndexRef.current = index;
    const character = CHARACTERS[index];
    const overlay = overlayRef.current;
    const card = overlayCardRef.current;
    const backdrop = backdropRef.current;

    overlay.setAttribute("aria-label", `${character.name}演武弹层`);
    overlay.querySelector(".frame-stack").setAttribute(
      "aria-label",
      `${character.name}角色立绘`,
    );
    overlay.querySelector(".character-title span").textContent = character.title;
    overlay.querySelector(".character-title h2").textContent = character.name;
    overlay.querySelector(".character-copy p").textContent = character.inscription;
    overlay.querySelector(".card-index strong").textContent = String(
      index + 1,
    ).padStart(2, "0");

    card.className = "character-card is-loading";
    overlay.className = "character-overlay is-preparing";
    overlay.hidden = false;
    backdrop.hidden = false;

    prepare()
      .then((frames) => {
        const context = canvasRef.current.getContext("2d", { alpha: true });
        drawCanvasFrame(context, frames[0]);
        const firstFrameId = window.requestAnimationFrame(() => {
          const secondFrameId = window.requestAnimationFrame(() => {
            clearActivatingSlot();
            overlay.classList.remove("is-preparing");
            backdrop.classList.add("is-visible");
            card.className = "character-card is-playing";
            playCanvasSequence(frames);
          });
          animationFrameIdsRef.current = [secondFrameId];
        });
        animationFrameIdsRef.current = [firstFrameId];
      })
      .catch(() => {
        clearActivatingSlot();
        activeIndexRef.current = null;
        overlay.hidden = true;
        backdrop.hidden = true;
      });
  }, [clearActivatingSlot, drawCanvasFrame, playCanvasSequence, prepare]);

  const deactivateStand = useCallback(() => {
    if (activeIndexRef.current === null || exitTimerRef.current !== null) {
      return;
    }

    clearAnimationFrames();
    clearActivatingSlot();
    backdropRef.current.classList.remove("is-visible");
    backdropRef.current.hidden = true;
    overlayRef.current.classList.add("is-exiting");
    exitTimerRef.current = window.setTimeout(() => {
      overlayRef.current.hidden = true;
      overlayRef.current.className = "character-overlay is-preparing";
      overlayCardRef.current.className = "character-card is-loading";
      activeIndexRef.current = null;
      exitTimerRef.current = null;
    }, EXIT_DURATION);
  }, [clearActivatingSlot, clearAnimationFrames]);

  useEffect(() => {
    return () => {
      clearAnimationFrames();
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, [clearAnimationFrames]);

  return (
    <main className="gallery-page">
      <div className="mist mist-left" />
      <div className="mist mist-right" />

      <header className="gallery-header">

        <div className="instruction">
          <h2>鬼灭</h2>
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

      <CharacterOverlay
        backdropRef={backdropRef}
        canvasRef={canvasRef}
        cardRef={overlayCardRef}
        onClose={deactivateStand}
        overlayRef={overlayRef}
      />

      <footer className="gallery-footer">
        <span>SCROLL TO EXPLORE</span>
        <div>
          <i />
          <i />
          <i />
        </div>
        <span>FRAME SEQUENCE · 04</span>
      </footer>

    </main>
  );
}

export default App;
