/**
 * Description badge helper.
 *
 * Category pages show a small pill on the trailing edge of every article row
 * whose text is the post `description` frontmatter, verbatim. Series posts use
 * that field as a progress marker — `第12天` / `第十二天`, `第1周总结`, `下周预告`,
 * … — and a new series only needs a meaningful description to get a badge; no
 * code change is required.
 *
 * The rule is deliberately trivial (trim to non-empty): the badge is a 1:1
 * mirror of the description, so nothing here second-guesses the content.
 *
 * This module is pure and framework-free; it is imported by the server-rendered
 * badge component and by the client-side category overlay alike.
 */

export function getDescriptionBadgeLabel(description?: string | null): string | undefined {
  if (typeof description !== 'string') return undefined
  const label = description.trim()
  return label || undefined
}
