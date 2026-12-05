import {
  ACESFilmicToneMapping,
  Frustum,
  type Material,
  Matrix4,
  type Object3D,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { compilePieces } from './compilePieces';
import { GpuFrameGate, type GpuFences } from './GpuFrameGate';
import { GpuTimer } from './GpuTimer';
import { opaqueByProgram } from './opaqueByProgram';
import { PostProcessing, sunOnPicture, type ColorGrade, SHARPNESS_MAX, SHARPNESS_MIN } from './PostProcessing';

export interface RenderSettings {
  /** The preset's own pixel ratio, kept while frames keep up (AdaptiveResolution's base scale). */
  readonly maxPixelRatio: number;
  /** Upper bound for the device pixel ratio (fill-rate budget on phones): the sharpest the dynamic resolution draws. */
  readonly sharpestPixelRatio?: number;
  readonly antialias: boolean;
  /** Draw through the colour pass (PostProcessing) where the device can: graded, with bloom and smooth edges. */
  readonly postProcessing: boolean;
  readonly bloom: boolean;
  readonly msaaSamples: number;
  /** The sun's real-time shadows (EnvironmentView): a shadow map this many texels square, or 0 for none. */
  readonly shadowMapSize: number;
}

/**
 * precompileGradually() lets a frame be drawn after this many new shaders:
 * a weak phone GPU compiles them in well under a second, far from the five
 * seconds Android waits before it reports the game not responding.
 */
const SHADERS_PER_PAUSE = 4;

/** Renderer names of WebGL implementations that run on the CPU instead of a GPU. */
const SOFTWARE_RENDERER = /swiftshader|llvmpipe|softpipe|software|basic render driver/i;

/** How far the dynamic resolution may lower the pixels when drawn in software, whatever the preset says. */
export const SOFTWARE_MIN_RESOLUTION_SCALE = 0.6;

/** True for a WebGL renderer name that runs on the CPU (gpuName.ts gives it before the renderer is made). */
export function isSoftwareRenderer(name: string | undefined): boolean {
  return name !== undefined && SOFTWARE_RENDERER.test(name);
}

/**
 * Owns the WebGL renderer, the scene graph root and the active camera.
 * Views add objects to `scene`; nothing outside the presentation layer
 * touches three.js directly.
 */
export class RenderHost {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(55, 1, 0.5, 1000);
  private readonly view = new Frustum();
  private readonly viewProjection = new Matrix4();
  /**
   * True when WebGL is emulated on the CPU (no GPU acceleration, headless
   * test browsers). Every pixel is then expensive, so the host renders at
   * one pixel per CSS pixel, turns off anisotropic filtering and leaves out
   * the edge smoothing; the entry point thins the plants and the shadows.
   */
  readonly softwareRendering: boolean;
  /** The GPU's name as WebGL reports it, for the performance display. */
  readonly gpu: string;
  /** The colour pass, or null where the scene goes straight to the screen (the low preset, older devices). */
  private readonly post: PostProcessing | null;
  /** No more than two frames on the GPU at once (GpuFrameGate): a fence after each frame drawn. */
  private readonly gpuGate: GpuFrameGate<WebGLSync>;
  /** A lost context's fences are no more: dropped, not asked about in the context restored. */
  /** The context lost or given back: its fences, and its GPU timer's queries (made again on the new one), are gone. */
  private readonly forgetFences = (event: Event): void => {
    this.gpuGate.forget();
    this.gpuTimer = null;
    if (event.type === 'webglcontextrestored' && this.timingGpu) {
      this.timeGpu();
    }
  };
  private readonly bufferSize = new Vector2();
  /** Scratch: where the sun is, as the camera sees it (setSun). */
  private readonly sunPoint = new Vector3();
  /** Share of the capped pixel ratio drawn at (AdaptiveResolution), and the size last asked for. */
  private resolutionScale = 1;
  private cssWidth = 0;
  private cssHeight = 0;
  private devicePixelRatio = 1;
  /** The drawing buffer's size and pixel ratio as last set, to skip resizing it to the same again. */
  private appliedWidth = 0;
  private appliedHeight = 0;
  private appliedPixelRatio = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly settings: RenderSettings,
  ) {
    // Throws if WebGL is unavailable. The entry point reports that to the player.
    this.renderer = new WebGLRenderer({ canvas, antialias: settings.antialias });
    // Filmic tone mapping: bright sky and sunlit paint roll off softly instead of clipping.
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.gpu = rendererName(this.renderer.getContext());
    this.softwareRendering = SOFTWARE_RENDERER.test(this.gpu);
    // On a GPU, no more than two frames on it at once. Drawn in software, the browser holds each frame back until the
    // one before is drawn already (the end-to-end tests run there), and the gate would only change their pace.
    this.gpuGate = new GpuFrameGate(this.softwareRendering ? NO_FENCES : webglFences(this.renderer.getContext()));
    canvas.addEventListener('webglcontextlost', this.forgetFences);
    canvas.addEventListener('webglcontextrestored', this.forgetFences);
    // A frame is several passes: render() starts the counts of draw calls and triangles once per frame.
    this.renderer.info.autoReset = false;
    // The scene's root never moves: left to update itself, it would make every object under it work out its matrix
    // again each frame, the static world's frozen ones too (freezeTransforms).
    this.scene.matrixAutoUpdate = false;
    // Soft-edged (percentage-closer) shadow maps, where the preset has them. Set once: switching them later
    // would rebuild every lit shader.
    this.renderer.shadowMap.enabled = settings.shadowMapSize > 0;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setOpaqueSort(opaqueByProgram(this.renderer.properties));
    this.post =
      settings.postProcessing && PostProcessing.supported(this.renderer)
        ? new PostProcessing(this.renderer, {
            bloom: settings.bloom,
            // In software every sample, and every pass, costs as much as a pixel: no smoothing at all.
            msaaSamples: this.softwareRendering ? 0 : settings.msaaSamples,
            smoothing: !this.softwareRendering,
          })
        : null;
  }

  /** Whether the picture goes through the colour pass: graded, with bloom and smooth edges. */
  get postProcessing(): boolean {
    return this.post !== null;
  }

  /** How the picture is drawn, for the performance display: through the colour pass, smoothed by MSAA or FXAA, or straight. */
  get pipeline(): string {
    if (this.post === null) {
      return 'direct';
    }
    if (this.post.samples > 0) {
      return `MSAA ${this.post.samples}×`;
    }
    return this.post.fxaaSmoothing ? 'FXAA' : 'graded';
  }

  /** Texture anisotropy to use: the GPU's maximum, up to 4, or 1 when rendering in software. */
  get anisotropy(): number {
    return this.softwareRendering ? 1 : Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
  }

  /** Draw calls and triangles of the last frame (three.js reuses this object). */
  get renderStats(): WebGLRenderer['info']['render'] {
    return this.renderer.info.render;
  }

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  /** Matches the drawing buffer to the canvas's CSS size, capping the pixel ratio. */
  setSize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    if (cssWidth <= 0 || cssHeight <= 0) {
      return; // Not laid out yet (hidden tab, zero-size container).
    }
    this.cssWidth = cssWidth;
    this.cssHeight = cssHeight;
    this.devicePixelRatio = devicePixelRatio;
    this.applySize();
  }

  /** Draws at `scale` (0..1) of the capped pixel ratio from now on: fewer pixels for slow devices. */
  setResolutionScale(scale: number): void {
    this.resolutionScale = scale;
    if (this.cssWidth > 0) {
      this.applySize();
    }
  }

  /** How the colour pass grades the picture from now on (the weather's: EnvironmentView.grade). Cheap. */
  setGrade(grade: Readonly<ColorGrade>): void {
    this.post?.setGrade(grade);
  }

  /**
   * The sun lies toward `direction` (unit: it is that far off), may glare on
   * the picture at `strength` (0..1) and send shafts through the air at
   * `shafts` (0..1): the colour pass draws its glare, the lens's ghosts and
   * the shafts round it (PostProcessing.setSun); not when drawn in software.
   * Call with the camera placed for the frame. Allocation-free.
   */
  setSun(direction: Readonly<{ x: number; y: number; z: number }>, strength: number, shafts = 0): void {
    // In software every pixel of the glare counts: none there.
    if (this.post === null || this.softwareRendering) {
      return;
    }
    this.camera.updateMatrixWorld();
    if ((strength > 0 || shafts > 0) && sunOnPicture(this.camera, direction, this.sunPoint)) {
      this.post.setSun(this.sunPoint.x, this.sunPoint.y, strength, shafts);
    } else {
      this.post.setSun(-10, -10, 0);
    }
  }

  /**
   * Compiles the shaders of everything in the scene now, hidden things too
   * (the night's lamps, the rain), as render() will draw them, and the colour
   * pass's own (the sun's shafts only where they are drawn, not in software),
   * so the first frames on the road do not stall compiling them (in software
   * a program takes a good part of a second). At boot: part-way, so the GPU
   * compiles those while the rest of the world is built, and at its end for
   * the rest (what compiled already is not compiled again). The commands go
   * to the GPU at once, not when the boot's long task ends.
   */
  precompile(): void {
    if (this.post === null) {
      this.renderer.compile(this.scene, this.camera);
    } else {
      this.post.compile(this.scene, this.camera, !this.softwareRendering);
    }
    this.renderer.getContext().flush();
  }

  /**
   * precompile(), a piece of the scene at a time, for phones: a weak GPU given
   * every shader at once is busy with them for seconds, and Android, whose own
   * drawing waits for it, reports the game not responding (an ANR). The
   * pieces go to the GPU a few new shaders at a time, and `pause` lets a frame
   * be drawn between; pieces whose shaders are compiled already cost nothing.
   * Then precompile() for the colour pass's own. At boot only.
   */
  async precompileGradually(pause: () => Promise<void>): Promise<void> {
    let compiling: Promise<unknown>[] = [];
    let sincePause = this.programCount();
    // For every piece three.js gathers the lights of the whole scene (the programs depend on them), walking every
    // object shown: hundreds of pieces walked the scene hundreds of times. Meanwhile the scene's parts without a
    // light in them are hidden, so the walk finds the lights at once. What is shown makes no program differ.
    const hidden = this.scene.children.filter((child) => child.visible && !holdsLight(child));
    for (const child of hidden) {
      child.visible = false;
    }
    try {
      for (const piece of compilePieces(this.scene)) {
        const before = this.programCount();
        const ready =
          this.post === null
            ? this.renderer.compileAsync(piece, this.camera, this.scene)
            : this.post.compileObject(piece, this.scene, this.camera);
        if (this.programCount() > before) {
          compiling.push(ready);
        }
        if (this.programCount() - sincePause >= SHADERS_PER_PAUSE) {
          this.renderer.getContext().flush();
          await Promise.all(compiling);
          compiling = [];
          await pause();
          sincePause = this.programCount();
        }
      }
    } finally {
      for (const child of hidden) {
        child.visible = true;
      }
    }
    this.precompile();
  }

  /**
   * Reads in every shader program made so far: where its uniforms and
   * attributes are, which three.js asks the GPU for the first time a
   * program draws, waiting on it (each program's link, then a question per
   * uniform). Asked at the end of the boot, behind the loading screen, not
   * on the road the first time the guard rails or a glow come into view.
   */
  readPrograms(): void {
    const programs = this.renderer.info.programs;
    if (programs === null) {
      return;
    }
    for (const program of programs) {
      program.getUniforms();
      program.getAttributes();
    }
  }

  /** Whether the preset draws shadow maps: then things out of view can still cast shadows into it. */
  get shadowsOn(): boolean {
    return this.renderer.shadowMap.enabled;
  }

  /**
   * The camera's view as it stands now (its matrices brought up to date),
   * for leaving out whole tiles beyond it (FarCulling). Call it once the
   * camera has moved for the frame. Allocation-free.
   */
  currentView(): Frustum {
    this.camera.updateMatrixWorld();
    this.viewProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    return this.view.setFromProjectionMatrix(this.viewProjection);
  }

  /** How many shader programs three.js has made so far. */
  get programTotal(): number {
    return this.programCount();
  }

  /**
   * The programs made after the first `count`, by their shader's name and
   * cache key's start (`?debug`: a program made on the road, not at boot,
   * stalls a weak GPU, and Android's drawing with it). Not per frame.
   */
  programsAfter(count: number): string[] {
    const late = (this.renderer.info.programs ?? []).slice(count);
    if (late.length === 0) {
      return [];
    }
    // Who draws with each: the objects whose material's program it is, by name (or their parents').
    const users = new Map<unknown, string[]>();
    this.scene.traverse((object) => {
      const material = (object as { material?: Material | Material[] }).material;
      for (const one of Array.isArray(material) ? material : material === undefined ? [] : [material]) {
        const program = (this.renderer.properties.get(one) as { currentProgram?: unknown }).currentProgram;
        if (program !== undefined) {
          const names = users.get(program) ?? [];
          names.push(`${one.type}:${object.name || object.parent?.name || object.type}:${(one as { color?: { getHexString(): string } }).color?.getHexString() ?? ''}:${one.toneMapped}`);
          users.set(program, names);
        }
      }
    });
    return late.map((program) => `${program.cacheKey.slice(0, 24)} used by ${(users.get(program) ?? ['nothing in the scene']).slice(0, 4).join(', ')}`);
  }

  private programCount(): number {
    return this.renderer.info.programs?.length ?? 0;
  }

  /**
   * Draws the sun's shadow map every other frame only (at 120 Hz and more):
   * the shadows then follow what moves 60 times a second or more, still
   * smooth, and the frame is spared the casters' second drawing half the time
   * (about a sixth of a flagship's frame). The shadows keep the matrix they
   * were drawn with, so they never slip. Off: every frame.
   */
  shadowsEveryOtherFrame = false;
  private shadowFrames = 0;
  /** The effects given up for the frame rate (setEffectLevel): the shadows' every other frame, the shafts, the bloom. */
  private effectLevel = 0;
  private gpuTimer: GpuTimer | null = null;
  /** Whether the GPU is timed (timeGpu), so a context given back is timed too. */
  private timingGpu = false;

  /**
   * Whether a frame may be drawn now (GpuFrameGate): the GPU is done with
   * the frame before last, or has had `waitedSeconds` (since the last frame
   * drawn) too long for it. Until then the picture waits and the game runs
   * on: a weak GPU handed frames faster than it draws them would queue them
   * up behind Android's own drawing. Allocation-free.
   */
  gpuReady(waitedSeconds: number): boolean {
    return this.gpuGate.ready(waitedSeconds);
  }

  /** Frames held back for the GPU since the start (gpuReady), for the performance display. */
  get framesHeldBack(): number {
    return this.gpuGate.heldBack;
  }

  /**
   * The effects a GPU short of time may give up, in the order it gives them
   * up (AdaptiveResolution's effect steps): the sun's shadows drawn every
   * other frame (where there are shadows), the sun's shafts, then the bloom
   * (where the colour pass blooms). None of them compiles a shader.
   */
  get effectSteps(): number {
    return (this.renderer.shadowMap.enabled ? 1 : 0) + (this.post?.blooms === true ? 2 : 0);
  }

  /** Gives up the first `level` of effectSteps' effects, and keeps the rest. Cheap. */
  setEffectLevel(level: number): void {
    this.effectLevel = Math.max(0, Math.floor(level));
    const shafts = this.renderer.shadowMap.enabled ? 2 : 1;
    this.post?.setEffectsAllowed(this.effectLevel < shafts + 1, this.effectLevel < shafts);
  }

  /** The effect step that draws the shadows every other frame: the first, where there are shadows. */
  private get shadowStep(): number {
    return this.renderer.shadowMap.enabled ? 1 : Number.POSITIVE_INFINITY;
  }

  /** The GPU's time for a frame, milliseconds (`?debug`: timeGpu()); 0 where it is not timed or cannot be. */
  get gpuMilliseconds(): number {
    return this.gpuTimer?.milliseconds ?? 0;
  }

  /** Times each frame's drawing on the GPU from now on (`?debug`), where the GPU can be timed. */
  timeGpu(): void {
    this.timingGpu = true;
    const gl = this.renderer.getContext();
    if (this.gpuTimer === null && typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      this.gpuTimer = new GpuTimer(gl);
    }
  }

  render(): void {
    this.gpuTimer?.begin();
    this.renderer.info.reset();
    const shadows = this.renderer.shadowMap;
    if (shadows.enabled) {
      shadows.autoUpdate = false;
      const everyOther = this.shadowsEveryOtherFrame || this.effectLevel >= this.shadowStep;
      shadows.needsUpdate = !everyOther || (this.shadowFrames++ & 1) === 0;
    }
    if (this.post === null) {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.post.render(this.scene, this.camera);
    }
    this.gpuTimer?.end();
    // The fence after the frame: gpuReady() waits for it two frames on.
    this.gpuGate.drawn();
  }

  /**
   * Draws a frame and hands the canvas to `take` at once, while the frame is
   * still in it (the drawing buffer is not kept past the task): photo mode's
   * picture (photoPicture).
   */
  capture<T>(take: (picture: HTMLCanvasElement) => T): T {
    this.render();
    return take(this.renderer.domElement);
  }

  /** Shows the picture through a CSS filter (photo mode's look), 'none' for none. Only the canvas's showing changes. */
  set filter(filter: string) {
    this.renderer.domElement.style.filter = filter === 'none' ? '' : filter;
  }

  /**
   * Shows the picture left to right the other way, like a reversing
   * camera's (the rear camera), so the truck's right is on the screen's
   * right. Only the canvas flips: the controls and menus over it do not.
   */
  set mirrored(mirrored: boolean) {
    this.renderer.domElement.style.transform = mirrored ? 'scaleX(-1)' : '';
  }

  /**
   * Resizes the drawing buffer, once: setPixelRatio() and setSize() would do
   * it twice. A resize waits for the GPU to finish what it was drawing (a
   * hitch), even to the same size, so an unchanged size is left alone.
   */
  private applySize(): void {
    const sharpest = this.settings.sharpestPixelRatio ?? this.settings.maxPixelRatio;
    const cap = this.softwareRendering ? Math.min(1, sharpest) : sharpest;
    // On a GPU never under one pixel per CSS pixel (the screen's own, if coarser): fewer shows as blocks, not as
    // speed. Drawn in software every pixel is the processor's work, and there fewer pixels are the speed.
    const full = Math.min(this.devicePixelRatio, cap);
    const floor = this.softwareRendering ? 0 : Math.min(full, 1);
    const pixelRatio = Math.max(full * this.resolutionScale, floor);
    if (
      this.cssWidth === this.appliedWidth &&
      this.cssHeight === this.appliedHeight &&
      pixelRatio === this.appliedPixelRatio
    ) {
      return;
    }
    this.appliedWidth = this.cssWidth;
    this.appliedHeight = this.cssHeight;
    this.appliedPixelRatio = pixelRatio;
    this.renderer.setDrawingBufferSize(this.cssWidth, this.cssHeight, pixelRatio);
    const buffer = this.renderer.getDrawingBufferSize(this.bufferSize);
    this.post?.setSize(buffer.x, buffer.y);
    // The fewer of the screen's pixels are drawn (the cap, the dynamic resolution), the more the picture is stretched
    // to the screen: FXAA's sharpening makes up for it (none drawn at the screen's own pixels but its own softening).
    const stretched = 1 - Math.min(1, pixelRatio / Math.max(this.devicePixelRatio, 1e-6));
    this.post?.setSharpness(SHARPNESS_MIN + (SHARPNESS_MAX - SHARPNESS_MIN) * stretched * 0.8);
    this.camera.aspect = this.cssWidth / this.cssHeight;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.forgetFences);
    canvas.removeEventListener('webglcontextrestored', this.forgetFences);
    this.gpuGate.dispose();
    this.post?.dispose();
    this.renderer.dispose();
  }
}

/** No fences: the gate lets every frame through. */
const NO_FENCES: GpuFences<WebGLSync> = { place: () => null, passed: () => true, remove: () => undefined };

/**
 * WebGL2's sync objects as the gate's fences (WebGLSync: one small object a
 * frame drawn). Without them (WebGL 1) none is placed and every frame is
 * drawn, as before; a lost context draws nothing, so nothing waits for it.
 */
function webglFences(gl: WebGLRenderingContext | WebGL2RenderingContext): GpuFences<WebGLSync> {
  if (!('fenceSync' in gl)) {
    return NO_FENCES;
  }
  return {
    place: () => gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0),
    passed: (fence) => gl.isContextLost() || gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED,
    remove: (fence) => gl.deleteSync(fence),
  };
}

/** Whether `object` is a light or holds one. */
function holdsLight(object: Object3D): boolean {
  let found = false;
  object.traverse((child) => {
    found ||= (child as { isLight?: boolean }).isLight === true;
  });
  return found;
}

/** The GPU's name. Browsers that hide it behind a generic name report it through a debug extension. */
function rendererName(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const name = String(gl.getParameter(gl.RENDERER));
  if (!/^webkit webgl$/i.test(name)) {
    return name;
  }
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return info === null ? name : String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
}
