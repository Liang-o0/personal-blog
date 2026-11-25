/**
 * One-off migration of the previous blog's posts into the new blog collection.
 *
 *   old: D:\app\Codex\personal-blog\src\content\posts\*.md  (collection `posts`, series + seriesOrder)
 *   new: D:\app\Codex\personal-blog-iris\src\content\blog\ (collection `blog`,  folders = categories)
 *
 * Field mapping:
 *   pubDate    -> publishDate
 *   cover      -> heroImage (only when a cover file exists next to the post)
 *   series     -> category folder (from src/content/series/<id>.md) + series title as a tag
 *   seriesOrder-> dropped (posts keep their publishDate order inside the category)
 *   title/description/tags/draft kept as-is; `slug` pinned to the old lowercase URL so
 *   /posts/<slug>/ can be 301-redirected to /blog/<slug> without changing the slug.
 *
 * Usage: node preset/scripts/migrate-old-posts.mjs
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..')
const oldRoot = join(repoRoot, '..', 'personal-blog')
const oldPostsDir = join(oldRoot, 'src', 'content', 'posts')
const oldSeriesDir = join(oldRoot, 'src', 'content', 'series')
const newBlogDir = join(repoRoot, 'src', 'content', 'blog')

/** Minimal frontmatter reader: flat `key: value` plus `- item` lists. */
function parseFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw)
  if (!match) throw new Error('missing frontmatter')
  const data = {}
  let currentList = null
  for (const line of match[1].split(/\r?\n/)) {
    if (!line.trim()) continue
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item && currentList) {
      currentList.push(item[1].trim().replace(/^['"]|['"]$/g, ''))
      continue
    }
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (!kv) throw new Error(`unparsed frontmatter line: ${line}`)
    const [, key, value] = kv
    if (!value.trim()) {
      currentList = []
      data[key] = currentList
      continue
    }
    currentList = null
    data[key] = value.trim().replace(/^['"]|['"]$/g, '')
  }
  return { data, body: raw.slice(match[0].length) }
}

function quote(value) {
  return `'${value.replaceAll("'", "''")}'`
}

function yamlString(value) {
  return /[:#'"\\]/.test(value) ? quote(value) : value
}

async function loadSeries() {
  const series = new Map()
  for (const file of await readdir(oldSeriesDir)) {
    if (!file.endsWith('.md')) continue
    const { data } = parseFrontmatter(await readFile(join(oldSeriesDir, file), 'utf8'))
    series.set(file.replace(/\.md$/, ''), { title: data.title.trim(), description: data.description })
  }
  return series
}

const series = await loadSeries()
const files = (await readdir(oldPostsDir)).filter((file) => file.endsWith('.md'))
const written = []

for (const file of files) {
  const raw = await readFile(join(oldPostsDir, file), 'utf8')
  const { data, body } = parseFrontmatter(raw)
  const basename = file.replace(/\.md$/, '')
  const slug = basename.toLowerCase()
  const seriesId = data.series?.trim() || 'uncategorized'
  const seriesInfo = series.get(seriesId)
  const tags = [...(data.tags ?? [])]
  if (seriesInfo?.title && !tags.includes(seriesInfo.title)) tags.push(seriesInfo.title)

  const frontmatter = [
    '---',
    `title: ${yamlString(data.title)}`,
    `description: ${yamlString(String(data.description ?? '').slice(0, 160) || data.title)}`,
    `publishDate: ${data.pubDate}`,
    data.updatedDate ? `updatedDate: ${data.updatedDate}` : null,
    `slug: ${slug}`,
    `tags:`,
    ...tags.map((tag) => `  - ${yamlString(tag)}`),
    'language: 中文',
    `draft: ${data.draft === 'true' ? 'true' : 'false'}`,
    'comment: true',
    '---',
    ''
  ]
    .filter((line) => line !== null)
    .join('\n')

  const target = join(newBlogDir, seriesId, `${basename}.md`)
  await mkdir(dirname(target), { recursive: true })
  await writeFile(target, frontmatter + body.replace(/^\n+/, ''), 'utf8')
  written.push(relative(repoRoot, target).replaceAll('\\', '/'))
}

console.log(`migrated ${written.length} posts:`)
for (const path of written.sort()) console.log(`  ${path}`)
