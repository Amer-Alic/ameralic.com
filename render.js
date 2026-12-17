// Renders posts/*.md into the static site: one HTML file per post, plus the
// Writing index, sitemap, and RSS feed. Output is plain HTML — nothing here
// runs at request time.
//
//   node render.js           write the site
//   node render.js --check   render in memory and report differences only

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { marked } from 'marked';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SITE = 'https://ameralic.com';
const AUTHOR = 'Amer Alić';
const CHECK_ONLY = process.argv.includes('--check');

const STATIC_PAGES = ['/', 'Blog', 'Projects'];

// Work and teaching lines that sit in the home page log between the posts.
const MILESTONES = [
  { date: '2025', kind: 'work', title: 'Became Head of Tech at Parallex', href: 'Projects#experience-title' },
  { date: '2023-11', kind: 'teach', title: 'Taught a web development course in Zenica', href: 'Projects#teaching-title' },
  { date: '2021', kind: 'work', title: 'Started freelancing in web development', href: 'Projects#experience-title' },
];

/* ---------- helpers ---------- */

const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const escapeAttr = (s) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
   .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function parseFrontmatter(raw, file) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error(`${file}: missing frontmatter block`);
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (!kv) throw new Error(`${file}: cannot parse frontmatter line: ${line}`);
    meta[kv[1]] = kv[2].trim().replace(/^["'](.*)["']$/, '$1');
  }
  for (const key of ['title', 'slug', 'date', 'summary', 'tag']) {
    if (!meta[key]) throw new Error(`${file}: frontmatter is missing "${key}"`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.date)) {
    throw new Error(`${file}: date must be YYYY-MM-DD, got "${meta.date}"`);
  }
  return { meta, body: m[2] };
}

// The social copy lives in an HTML comment at the end of the post so one idea
// stays in one file. publish.js reads it; the site never sees it.
function splitSocial(body) {
  const m = body.match(/<!--\s*social\b([\s\S]*?)-->/i);
  return { body: m ? body.replace(m[0], '').trimEnd() : body, social: m ? m[1].trim() : '' };
}

// Straight quotes and ellipses to typographic equivalents, matching the
// hand-written style of the original posts. Code and raw HTML are left alone.
function typographic(src) {
  const stash = [];
  const keep = (s) => s.replace(/```[\s\S]*?```|`[^`\n]*`|<[^>\n]+>/g, (hit) => {
    stash.push(hit);
    return `\0${stash.length - 1}\0`;
  });
  const restore = (s) => s.replace(/\0(\d+)\0/g, (_, i) => stash[Number(i)]);

  let out = keep(src);
  out = out.replace(/\.\.\./g, '…');
  out = out.replace(/(^|[\s(\[{<"'])"/g, '$1“').replace(/"/g, '”');
  out = out.replace(/(\w)'(\w)/g, '$1’$2');
  out = out.replace(/(^|[\s(\[{<“])'/g, '$1‘').replace(/'/g, '’');
  return restore(out);
}

// A line `::video youtube:VIDEO_ID "Caption"` becomes a still with a play
// button that links to YouTube; site.js swaps in the player on click, so the
// page loads nothing from YouTube until someone asks for the video.
const VIDEO_LINE = /^::video youtube:([\w-]{11})(?:[ \t]+"([^"\n]*)")?[ \t]*$/gm;

function expandVideos(src) {
  return src.replace(VIDEO_LINE, (_, id, caption = '') => {
    const label = caption ? `Play video: ${caption}` : 'Play video';
    return `<figure class="video">
<a class="video__play" href="https://www.youtube.com/watch?v=${id}" data-youtube="${id}" style="background-image:url(https://i.ytimg.com/vi/${id}/hqdefault.jpg)" aria-label="${escapeAttr(label)}"></a>
${caption ? `<figcaption>${escapeAttr(caption)}</figcaption>\n` : ''}</figure>`;
  });
}

const kindLabel = (kind) => (kind === 'video' ? '&#9654; video' : kind);
const kindClass = (kind) => (kind === 'video' ? 'log__kind log__kind--video' : 'log__kind');

function readTimeOf(markdown) {
  const words = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`\[\]()!-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 200));
}

const rfc822 = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 9)).toUTCString();
};

// Compares meaning, not markup — indentation and entity spelling change when a
// post moves to Markdown, but the words must not.
const normalizeText = (html) =>
  html.replace(/<script[\s\S]*?<\/script>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&ldquo;|&rdquo;|[“”]/g, '"')
      .replace(/&lsquo;|&rsquo;|[‘’]/g, "'")
      .replace(/&mdash;|—/g, '--')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();

/* ---------- load ---------- */

const postFiles = existsSync(join(ROOT, 'posts'))
  ? readdirSync(join(ROOT, 'posts')).filter((f) => f.endsWith('.md')).sort()
  : [];

const posts = [];
for (const file of postFiles) {
  const { meta, body } = parseFrontmatter(read(join('posts', file)), file);
  if (String(meta.draft).toLowerCase() === 'true') continue;
  const { body: prose } = splitSocial(body);
  const withVideos = expandVideos(prose);
  posts.push({
    ...meta,
    file,
    url: `${SITE}/${meta.slug}`,
    kind: withVideos === prose ? 'essay' : 'video',
    readTime: readTimeOf(prose.replace(VIDEO_LINE, '')),
    html: marked.parse(typographic(withVideos), { mangle: false, headerIds: false }),
  });
}
posts.sort((a, b) => b.date.localeCompare(a.date));

/* ---------- render ---------- */

const outputs = new Map();
const postTemplate = read('templates/post.html');
const blogTemplate = read('templates/blog.html');

for (const post of posts) {
  const jsonld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.summary,
    datePublished: post.date,
    dateModified: post.date,
    url: post.url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': post.url },
    author: { '@type': 'Person', name: AUTHOR, url: SITE },
    publisher: { '@type': 'Person', name: AUTHOR, url: SITE },
    inLanguage: 'en',
  });

  const indented = post.html.trimEnd().split('\n').map((l) => (l ? '        ' + l : l)).join('\n');

  outputs.set(`${post.slug}.html`, postTemplate
    .replace(/{{title}}/g, escapeAttr(post.title))
    .replace(/{{summary}}/g, escapeAttr(post.summary))
    .replace(/{{url}}/g, post.url)
    .replace(/{{date}}/g, post.date)
    .replace(/{{readTime}}/g, String(post.readTime))
    .replace(/{{kindClass}}/g, kindClass(post.kind))
    .replace(/{{kind}}/g, kindLabel(post.kind))
    .replace(/{{jsonld}}/g, jsonld)
    .replace('{{body}}', indented));
}

const logRow = ({ date, kind, title, href, desc }) => `        <li>
          <span class="log__date">${date}</span>
          <span class="${kindClass(kind)}">${kindLabel(kind)}</span>
          <span class="log__title"><a href="${href}">${escapeAttr(title)}</a>${desc ? `
            <span class="log__desc">${escapeAttr(desc)}</span>` : ''}</span>
        </li>`;

// Writing index: every post, newest first, with its summary.
const writingRows = posts.map((p) => logRow({
  date: p.date, kind: p.kind, title: p.title, href: p.slug, desc: p.summary,
})).join('\n');
outputs.set('Blog.html', blogTemplate.replace('{{log}}', writingRows
  ? `      <ol class="log">\n${writingRows}\n      </ol>`
  : '      <p>Nothing published yet.</p>'));

// Home page log: posts and milestones together, newest first.
const homeRows = [
  ...posts.map((p) => ({ date: p.date.slice(0, 7), kind: p.kind, title: p.title, href: p.slug })),
  ...MILESTONES,
].sort((a, b) => b.date.localeCompare(a.date)).map(logRow).join('\n');
const homepage = read('index.html');
const logPattern = /(      <ol class="log"[^>]*>)[\s\S]*?(      <\/ol>)/;
if (!logPattern.test(homepage)) throw new Error('index.html: log list not found');
outputs.set('index.html', homepage.replace(logPattern, `$1\n${homeRows}\n$2`));

// Sitemap: static pages plus every post.
const newest = posts[0]?.date ?? new Date().toISOString().slice(0, 10);
const urls = [
  ...STATIC_PAGES.map((p) => ({ loc: p === '/' ? `${SITE}/` : `${SITE}/${p}`, lastmod: newest })),
  ...posts.map((p) => ({ loc: p.url, lastmod: p.date })),
];
outputs.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
  </url>`).join('\n')}
</urlset>
`);

// RSS, so people can subscribe without a platform in the middle. The guid keeps
// the .html address: changing it would show old posts as new in feed readers.
outputs.set('feed.xml', `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Amer Alić</title>
    <link>${SITE}/</link>
    <description>Essays on software, craft, work, and the age of AI.</description>
    <language>en</language>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/>
${posts.map((p) => `    <item>
      <title>${escapeAttr(p.title)}</title>
      <link>${p.url}</link>
      <guid isPermaLink="true">${p.url}.html</guid>
      <pubDate>${rfc822(p.date)}</pubDate>
      <description>${escapeAttr(p.summary)}</description>
    </item>`).join('\n')}
  </channel>
</rss>
`);

/* ---------- write ---------- */

let changed = 0;
for (const [name, contents] of outputs) {
  const path = join(ROOT, name);
  const previous = existsSync(path) ? readFileSync(path, 'utf8') : null;

  if (previous === contents) continue;
  changed++;

  if (previous && name.endsWith('.html')) {
    const before = normalizeText(previous);
    const after = normalizeText(contents);
    if (before !== after) {
      console.log(`  ~ ${name} — text content differs from the previous version`);
      const i = [...before].findIndex((c, n) => c !== after[n]);
      if (i >= 0) {
        console.log(`      was: …${before.slice(Math.max(0, i - 60), i + 60)}…`);
        console.log(`      now: …${after.slice(Math.max(0, i - 60), i + 60)}…`);
      }
    } else {
      console.log(`  = ${name} — markup regenerated, text identical`);
    }
  } else {
    console.log(`  ${previous ? '~' : '+'} ${name}`);
  }

  if (!CHECK_ONLY) writeFileSync(path, contents);
}

console.log(CHECK_ONLY
  ? `\ncheck: ${posts.length} post(s), ${changed} file(s) would change. Nothing written.`
  : `\nrendered ${posts.length} post(s), ${changed} file(s) written.`);
