/**
 * Wrap answer sections of a post so the reading experience can style them separately.
 *
 * Two post shapes are supported:
 *
 * 1. Series posts ("第N天答案：" / "今日答案："):
 *    Everything from the first day-answer marker down to the end of the post
 *    becomes one card. This is the original behaviour and is unchanged.
 *
 * 2. Practice / Q&A posts (**答案：** / **参考答案：**):
 *    A paragraph that STARTS with a bold "答案：" or "参考答案：" label opens a
 *    card. The card runs until the next heading, horizontal rule, or the next
 *    bold answer label. This lets an article hold several independent answers
 *    (for example one per exercise) without swallowing the sections that follow.
 *
 * The inline label is deliberately structural: only a bold label at the start of
 * a paragraph with a colon matches. A bare "答案" mentioned in prose (such as
 * "建议先独立思考，再看答案。") is never treated as an answer start.
 *
 * DOM shape is a contract with `src/assets/styles/answer-reveal.css`:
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
 * Post Markdown never contains any of these markers by hand.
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
// 识别「第N天答案」「今日答案」「今天答案」等写法，冒号可省略（系列文章）。
const ANSWER_MARKER = new RegExp(`(?:(?:第\\s*${NUMBER}\\s*天|今[日天])答案)\\s*[:：]?`)
// 练习/问答文章：段落以加粗的「答案：」或「参考答案：」开头才算答案标记。
const INLINE_ANSWER_LABEL = /^(?:参考)?答案\s*[:：]/
const QUESTION_MARKER = '今天的问题是：'
const HEADING_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])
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

/** First child that is not empty whitespace text. */
function firstContentChild(node: HastNode): HastNode | undefined {
  for (const child of node.children ?? []) {
    if (child.type === 'text' && (child.value ?? '').trim() === '') continue
    return child
  }
  return undefined
}

/**
 * True when a paragraph opens with a bold answer label:
 *   <p><strong>答案：</strong> …</p>
 *   <p><strong>参考答案：</strong></p>
 * The bold requirement is what keeps prose like "建议先独立思考，再看答案。"
 * from being mistaken for an answer.
 */
function isInlineAnswerStart(node: HastNode): boolean {
  if (node.tagName !== 'p') return false
  const first = firstContentChild(node)
  if (!first || (first.tagName !== 'strong' && first.tagName !== 'b')) return false
  return INLINE_ANSWER_LABEL.test(textOf(first).trim())
}

/** A heading, a thematic break, or the next answer label ends the current card. */
function isCardBoundary(node: HastNode): boolean {
  const tag = node.tagName ?? ''
  return HEADING_TAGS.has(tag) || tag === 'hr' || isInlineAnswerStart(node)
}

function buildCard(toggleId: string, bodyChildren: HastNode[]): HastNode {
  // 三段结构：开关（input）、开关文字（label）、被遮住的内容（body）。
  // 只加开关、不包 body 的话，模糊规则得写 `> *:not(input):not(label)`，
  // 每加一个辅助节点就要改一次选择器；包一层 body 后 CSS 只认三个类名。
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
    children: bodyChildren
  }
  return {
    type: 'element',
    tagName: 'div',
    properties: { 'data-answer-reveal': 'true', className: ['answer-reveal'] },
    children: [toggle, label, body]
  }
}

/** Detect answer sections after Markdown has become HAST, preserving generated rich HTML. */
export function rehypeAnswerReveal() {
  return (tree: HastNode) => {
    const children = tree.children ?? []
    for (const node of children) markQuestion(node)

    // 1) 系列文章：第一个「第N天答案 / 今日答案」到文末，一张卡（保持旧行为）。
    const answerIndex = children.findIndex((node) => {
      if (!BLOCK_TAGS.has(node.tagName ?? '')) return false
      const text = textOf(node)
      const match = ANSWER_MARKER.exec(text)
      return match !== null && text.slice(0, match.index).trim().length <= 80
    })

    if (answerIndex !== -1) {
      const answerNode = children[answerIndex]
      const match = ANSWER_MARKER.exec(textOf(answerNode))
      if (!match) return
      const [before, answerStart] = splitAt(answerNode, match.index)
      const wrapper = buildCard(nextToggleId(children), [
        answerStart,
        ...children.slice(answerIndex + 1)
      ])
      tree.children = [...children.slice(0, answerIndex), ...(before ? [before] : []), wrapper]
      return
    }

    // 2) 练习/问答文章：每个加粗「答案：」段落一张卡，到下一个标题 / 分割线 / 下一张答案卡为止。
    let cardIndex = 0
    const output: HastNode[] = []
    let index = 0
    while (index < children.length) {
      const node = children[index]
      if (!isInlineAnswerStart(node)) {
        output.push(node)
        index += 1
        continue
      }
      let end = index + 1
      while (end < children.length && !isCardBoundary(children[end])) end += 1
      cardIndex += 1
      output.push(buildCard(`answer-reveal-${cardIndex}`, children.slice(index, end)))
      index = end
    }
    tree.children = output
  }
}
