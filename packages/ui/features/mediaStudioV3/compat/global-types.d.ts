declare interface EyeDropperOpenOptions {
  signal?: AbortSignal;
}

declare interface EyeDropperResult {
  sRGBHex: string;
}

declare interface EyeDropper {
  open(options?: EyeDropperOpenOptions): Promise<EyeDropperResult>;
}

declare const EyeDropper: {
  prototype: EyeDropper;
  new (): EyeDropper;
};

declare module 'soundtouchjs' {
  export class SoundTouch {
    rate: number;
    tempo: number;
    pitch: number;
    putSamples(samples: Float32Array | number[], numFrames?: number): void;
    receiveSamples(samples: Float32Array | number[], numFrames?: number): number;
    clear(): void;
  }
  export class SimpleFilter {
    constructor(source: unknown, pipe: SoundTouch);
    extract(target: Float32Array, numFrames: number): number;
    sourcePosition: number;
    outputBufferLength: number;
  }
  export class WebAudioBufferSource {
    constructor(buffer: AudioBuffer);
    position: number;
    extract(target: Float32Array, numFrames: number, position?: number): number;
  }
  export class PitchShifter {
    constructor(context: BaseAudioContext, buffer: AudioBuffer, bufferSize: number);
    pitch: number;
    tempo: number;
    rate: number;
    percentagePlayed: number;
    duration: number;
    on(event: string, fn: (...args: unknown[]) => void): void;
    connect(node: AudioNode): void;
    disconnect(): void;
  }
}
