try {
  const { color, mode } = JSON.parse(localStorage.getItem('cep-payi-theme') || '{}');
  document.documentElement.dataset.color = color || 'yesil';
  document.documentElement.dataset.theme =
    mode === 'system'
      ? matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light'
      : mode || 'light';
} catch {}
