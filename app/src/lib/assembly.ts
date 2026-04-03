// Video assembly: concatenate clips + overlay audio → output MP4
// Architecture: runs via @ffmpeg/ffmpeg WASM in Cloudflare Workers
// FFmpeg command builders for the assembly pipeline

export interface FfmpegCommand {
  args: string[];
  inputFiles: string[];
  outputFile: string;
  r2Keys: string[];
}

// Build FFmpeg args for concatenating clips with audio overlay
// Uses filter_complex for proper concatenation with audio mixing
export function buildConcatFilterCommand(
  clips: string[],
  audioKey: string | null,
  outputPath: string
): string[] {
  const args: string[] = [];

  // Add all clip inputs
  for (let i = 0; i < clips.length; i++) {
    args.push('-i', `clip${i}.mp4`);
  }

  // Add audio input if present
  if (audioKey) {
    args.push('-i', 'audio.mp3');
  }

  // Build filter_complex for concatenation
  let filterParts: string[] = [];
  for (let i = 0; i < clips.length; i++) {
    filterParts.push(`[${i}:v]`);
  }
  const concatInput = filterParts.join('');
  let filterComplex = `${concatInput}concat=n=${clips.length}:v=1:a=0[outv]`;
  let mapV = '[outv]';
  let mapA = '-map';
  let audioMap = '';

  if (audioKey) {
    filterComplex += `;[${clips.length}:a]volume=1[aud]`;
    audioMap = '[audf]';
  }

  const finalFilter = audioKey
    ? filterComplex + `;[aud]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[audf]`
    : filterComplex;

  args.push('-filter_complex', finalFilter, '-map', mapV);
  if (audioKey) {
    args.push('-map', mapA, audioMap);
  }
  args.push(
    '-c:v', 'libx264',
    '-preset', 'ultrafast',
    '-crf', '28',
    '-c:a', audioKey ? 'aac' : 'copy',
    '-b:a', '128k',
    '-movflags', '+faststart',
    outputPath
  );

  return args;
}

// Simple concat without re-encoding (fastest, requires same codec/resolution)
export function buildSimpleConcatCommand(
  _clips: string[],
  outputPath: string
): string[] {
  return [
    '-f', 'concat',
    '-safe', '0',
    '-i', 'concat.txt',
    '-c', 'copy',
    '-movflags', '+faststart',
    outputPath,
  ];
}
