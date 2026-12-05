/** Queries kept in flight: their results come back a few frames after the frame they time. */
const QUERIES = 6;
/** The average follows each new frame by this share. */
const SMOOTHING = 0.1;

/** EXT_disjoint_timer_query_webgl2's names (not in the DOM typings). */
interface TimerQueryExtension {
  readonly TIME_ELAPSED_EXT: number;
  readonly GPU_DISJOINT_EXT: number;
}

/**
 * How long the GPU takes to draw a frame (`?debug`): a WebGL2 timer query
 * round each frame's drawing, read back a few frames later, averaged. Where
 * the GPU has no timer (many phones' Mali and PowerVR) `available` is false
 * and the time stays 0. The queries are made once; allocation-free per frame.
 */
export class GpuTimer {
  private readonly extension: TimerQueryExtension | null;
  private readonly queries: (WebGLQuery | null)[] = [];
  private readonly pending = new Uint8Array(QUERIES);
  private next = 0;
  private timing = false;
  private averageMs = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.extension = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerQueryExtension | null;
    if (this.extension !== null) {
      for (let i = 0; i < QUERIES; i++) {
        this.queries.push(gl.createQuery());
      }
    }
  }

  /** Whether the GPU can be timed. */
  get available(): boolean {
    return this.extension !== null;
  }

  /** The GPU's time for a frame, milliseconds, averaged over the last few dozen frames (0 until known). */
  get milliseconds(): number {
    return this.averageMs;
  }

  /** Call before the frame's drawing. */
  begin(): void {
    const extension = this.extension;
    if (extension === null) {
      return;
    }
    this.collect();
    const query = this.queries[this.next] ?? null;
    if (query === null || this.pending[this.next] === 1) {
      return;
    }
    this.gl.beginQuery(extension.TIME_ELAPSED_EXT, query);
    this.timing = true;
  }

  /** Call after the frame's drawing. */
  end(): void {
    if (this.extension === null || !this.timing) {
      return;
    }
    this.gl.endQuery(this.extension.TIME_ELAPSED_EXT);
    this.timing = false;
    this.pending[this.next] = 1;
    this.next = (this.next + 1) % QUERIES;
  }

  dispose(): void {
    for (const query of this.queries) {
      if (query !== null) {
        this.gl.deleteQuery(query);
      }
    }
  }

  /** Reads back the queries whose results have come. */
  private collect(): void {
    const gl = this.gl;
    const disjoint = gl.getParameter(this.extension!.GPU_DISJOINT_EXT) as boolean;
    for (let i = 0; i < QUERIES; i++) {
      const query = this.queries[i] ?? null;
      if (this.pending[i] === 0 || query === null || !(gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE) as boolean)) {
        continue;
      }
      this.pending[i] = 0;
      if (disjoint) {
        continue;
      }
      const ms = (gl.getQueryParameter(query, gl.QUERY_RESULT) as number) / 1e6;
      this.averageMs = this.averageMs === 0 ? ms : this.averageMs + (ms - this.averageMs) * SMOOTHING;
    }
  }
}
