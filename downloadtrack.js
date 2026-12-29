import { ytdlp } from './ytdlp.js';

export async function downloadTrack({
  url,
  format = 'mp3',
  outputTemplate = '%(artist,uploader)s - %(title)s.%(ext)s',
  onProgress,
  signal,
} = {}) {
  const flags = [
    '--extract-audio',
    '--audio-format',
    format,
    '--audio-quality',
    '0',
    '--newline',
    '--progress-template',
    'download:PROGRESS:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s',
    '-o',
    outputTemplate,
    url,
  ];

  return ytdlp({
    flags,
    signal,
    onStdout: (line) => {
      if (line.startsWith('PROGRESS:') && onProgress) {
        const [percent, speed, eta] = line
          .slice('PROGRESS:'.length)
          .split('|');
        onProgress({
          percent: percent?.trim(),
          speed: speed?.trim(),
          eta: eta?.trim(),
        });
      }
    },
  });
}
