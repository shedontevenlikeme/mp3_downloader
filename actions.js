async function metadata({ url }) {
  const flags = [
    '--dump-single-json',
    '--skip-download',
    '--flat-playlist',
    '--no-warnings',
    url,
  ];

  return true;
}
