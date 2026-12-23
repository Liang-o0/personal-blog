/**
 * Wrap the answer section of a post so the reading experience can style it separately.
 *
 * Post body pattern:
 *
 *   今天的问题是：
 *   ...
 *   第一天答案：...
 *
 * The block that contains "今天的问题是：" is flagged with `data-question-marker`.
 * Everything from "第N天答案：" down to the end of the post becomes one card:
 *
 *   <div data-answer-reveal="true" class="answer-reveal">
 *     <input type="checkbox" class="answer-reveal__toggle" id="answer-reveal-1">
 *     <label class="answer-reveal__label" for="answer-reveal-1">…开关文字…</label>
 *     <div class="answer-reveal__body">…答案正文…</div>
 *   </div>
 *
 * The checkbox is the only state holder: `answer-reveal.css` blurs
 * `.answer-reveal__body` until it is `:hover` (desktop peek), `:checked`
 * (tap/click to pin) or contains focus (keyboard). No client-side JS.
 *
 * DOM shape is a contract with `src/assets/styles/answer-reveal.css`: change one,
 * change the other. Post Markdown never contains any of these markers by hand.
 *
 * Ported from the previous blog (`src/lib/answer-reveal.ts`) so existing posts keep
 * their structure.
 */
const LABEL_OPEN = '查看答案'
const LABEL_CLOSE = '收起答案'

type HastNode = {
  type: string
  tagName?: string
  properties?: Record<string, unknown>
  children?: HastNode[]
  value?: string
}

const NUMBER = '[0-9０-９零〇一二两三四五六七八九十百千万]+'
// 识别「第N天答案」「今日答案」「今天答案」等写法，冒号可省略。
const ANSWER_MARKER = new RegExp(`(?:(?:第\\s*${NUMBER}\\s*天|今[日天])答案)\\s*[:：]?`)
const QUESTION_MARKER = '今天的问题是：'
const BLOCK_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'details',
  'div',
  'dl',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'section',
  'table',
  'ul'
])

function textNode(value: string): HastNode {
  return { type: 'text', value }
}

/**
 * Stable per-document id: a post with several answer cards still gets unique ids,
 * and the same post always renders the same id (no build-to-build churn).
 */
function nextToggleId(children: HastNode[]): string {
  const used = children.filter((node) => node.properties?.['data-answer-reveal']).length
  return `answer-reveal-${used + 1}`
}

function textOf(node: HastNode): string {
  if (node.type === 'text') return node.value ?? ''
  return (node.children ?? []).map(textOf).join('')
}

function copyWithChildren(node: HastNode, children: HastNode[]): HastNode {
  return { ...node, children }
}

function splitAt(node: HastNode, offset: number): [HastNode | null, HastNode] {
  if (node.type === 'text') {
    return [
      offset > 0 ? { ...node, value: node.value!.slice(0, offset) } : null,
      { ...node, value: node.value!.slice(offset) }
    ]
  }
  const children = node.children ?? []
  const before: HastNode[] = []
  const after: HastNode[] = []
  let remaining = offset
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index]
    const length = textOf(child).length
    if (remaining >= length) {
      before.push(child)
      remaining -= length
      continue
    }
    const [childBefore, childAfter] = splitAt(child, remaining)
    if (childBefore) before.push(childBefore)
    after.push(childAfter, ...children.slice(index + 1))
    break
  }
  return [before.length ? copyWithChildren(node, before) : null, copyWithChildren(node, after)]
}

function markQuestion(node: HastNode) {
  if (BLOCK_TAGS.has(node.tagName ?? '') && textOf(node).includes(QUESTION_MARKER)) {
    node.properties = { ...(node.properties ?? {}), 'data-question-marker': 'true' }
  }
}

/** Detect answer sections after Markdown has become HAST, preserving generated rich HTML. */
export function rehypeAnswerReveal() {
  return (tree: HastNode) => {
    const children = tree.children ?? []
    const answerIndex = children.findIndex((node) => {
      markQuestion(node)
      if (!BLOCK_TAGS.has(node.tagName ?? '')) return false
      const text = textOf(node)
      const match = ANSWER_MARKER.exec(text)
      return match !== null && text.slice(0, match.index).trim().length <= 80
    })
    if (answerIndex === -1) return
    const answerNode = children[answerIndex]
    const match = ANSWER_MARKER.exec(textOf(answerNode))
    if (!match) return
    const [before, answerStart] = splitAt(answerNode, match.index)

    // 三段结构：开关（input）、开关文字（label）、被遮住的内容（body）。
    // 只加开关、不包 body 的话，模糊规则得写 `> *:not(input):not(label)`，
    // 每加一个辅助节点就要改一次选择器；包一层 body 后 CSS 只认三个类名。
    const toggleId = nextToggleId(children)
    const toggle: HastNode = {
      type: 'element',
      tagName: 'input',
      properties: {
        type: 'checkbox',
        id: toggleId,
        className: ['answer-reveal__toggle']
      }
    }
    const label: HastNode = {
      type: 'element',
      tagName: 'label',
      properties: { htmlFor: toggleId, className: ['answer-reveal__label'] },
      children: [
        {
          type: 'element',
          tagName: 'span',
          properties: { className: ['answer-reveal__label-open'] },
          children: [textNode(LABEL_OPEN)]
        },
        {
          type: 'element',
          tagName: 'span',
          properties: { className: ['answer-reveal__label-close'] },
          children: [textNode(LABEL_CLOSE)]
        }
      ]
    }
    const body: HastNode = {
      type: 'element',
      tagName: 'div',
      properties: { className: ['answer-reveal__body'] },
      children: [answerStart, ...children.slice(answerIndex + 1)]
    }
    const wrapper: HastNode = {
      type: 'element',
      tagName: 'div',
      properties: { 'data-answer-reveal': 'true', className: ['answer-reveal'] },
      children: [toggle, label, body]
    }
    tree.children = [...children.slice(0, answerIndex), ...(before ? [before] : []), wrapper]
  }
}
