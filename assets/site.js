// Search, copy buttons and the table of contents. The pages work without it.

const TEXT = {
  id: {
    empty: (query) => `Tidak ada hasil untuk "${query}". Coba kata lain, misalnya sebagian dari pesan error.`,
    copy: 'Salin',
    copied: 'Tersalin',
    failed: 'Gagal menyalin',
  },
  en: {
    empty: (query) => `No results for "${query}". Try another word, such as part of the error message.`,
    copy: 'Copy',
    copied: 'Copied',
    failed: 'Could not copy',
  },
}[document.documentElement.lang];

// Remembered for the next visit to the first page.
for (const link of document.querySelectorAll('[data-language]')) {
  link.addEventListener('click', () => {
    try {
      localStorage.setItem('language', link.dataset.language);
    } catch {
      // Storage is blocked; the link still works.
    }
  });
}

const input = document.getElementById('search');
const results = document.getElementById('results');

function find(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return window.SEARCH_INDEX.map((entry) => {
    const title = entry.title.toLowerCase();
    const text = entry.text.toLowerCase();
    let score = 0;
    for (const word of words) {
      if (title.includes(word)) score += 10;
      else if (text.includes(word)) score += 1;
      else return null;
    }
    return { entry, score, at: text.indexOf(words[0]) };
  })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8);
}

function show() {
  const query = input.value.trim();
  results.replaceChildren();
  results.hidden = !query;
  if (!query) return;
  const found = find(query);
  if (!found.length) {
    const empty = document.createElement('p');
    empty.textContent = TEXT.empty(query);
    results.append(empty);
  }
  for (const { entry, at } of found) {
    const link = document.createElement('a');
    link.href = entry.url;
    const title = document.createElement('strong');
    title.textContent = entry.title === entry.page ? entry.page : `${entry.page}: ${entry.title}`;
    const start = Math.max(0, at - 40);
    const excerpt = document.createElement('span');
    excerpt.textContent = `${start ? '...' : ''}${entry.text.slice(start, start + 130)}...`;
    link.append(title, excerpt);
    link.addEventListener('click', () => (results.hidden = true));
    results.append(link);
  }
}

input.addEventListener('input', show);
input.addEventListener('focus', show);
document.addEventListener('click', (event) => {
  if (!event.target.closest('.search')) results.hidden = true;
});
document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !event.target.closest('input, textarea')) {
    event.preventDefault();
    input.focus();
  }
  if (!event.target.closest('.search')) return;
  if (event.key === 'Escape') {
    results.hidden = true;
    return;
  }
  const links = [...results.querySelectorAll('a')];
  if (!links.length || results.hidden) return;
  const position = links.indexOf(document.activeElement);
  if (event.key === 'Enter' && event.target === input) links[0].click();
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    links[Math.min(position + 1, links.length - 1)].focus();
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    (position > 0 ? links[position - 1] : input).focus();
  }
});

if (navigator.clipboard) {
  for (const block of document.querySelectorAll('.code')) {
    const button = document.createElement('button');
    button.className = 'copy';
    button.textContent = TEXT.copy;
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(block.querySelector('code').textContent);
        button.textContent = TEXT.copied;
      } catch {
        button.textContent = TEXT.failed;
      }
      setTimeout(() => (button.textContent = TEXT.copy), 1500);
    });
    block.append(button);
  }
}

const contents = document.querySelector('.nav');
if (contents) {
  if (matchMedia('(max-width: 820px)').matches) contents.open = false;
  const links = new Map(
    [...contents.querySelectorAll('ul ul a')].map((a) => [decodeURIComponent(a.hash.slice(1)), a]),
  );
  const headings = [...document.querySelectorAll('.doc h2')];
  const mark = () => {
    const current = headings.findLast((h) => h.getBoundingClientRect().top < 120);
    for (const [id, link] of links) link.classList.toggle('now', id === current?.id);
  };
  addEventListener('scroll', mark, { passive: true });
  mark();
}
