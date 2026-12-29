import React, { useEffect, useId } from 'react'
import PropTypes from 'prop-types'
import MarkdownIt from 'markdown-it'
import { useDisplay } from '../context/DisplayContext'
import { escapeHtml, openableFrom, ruleKey, linkPayload, injectLinks } from './links'
import { changeSources, isPathChanged } from './patches'
import { joinSigns } from './repeats'

// No images: a creature another user wrote could make the reader's browser fetch from
// any site (4bwx). The action icons are their own rule.
const configure = () => MarkdownIt({ breaks: true }).disable('image').use(actions_plugin).use(scroll_tables_plugin)

function markdown(text) {
  let configured_md = configure()
  if (text) {
    return configured_md.render(text)
  }
}

function markdown_inline(text) {
  if (text) {
    let configured_md = configure()

    const defaultSoftBreak = configured_md.renderer.rules.hardbreak
    configured_md.renderer.rules.paragraph_open = function (
      tokens,
      idx,
      options,
      env,
      self
    ) {
      return ''
    }
    configured_md.renderer.rules.paragraph_close = defaultSoftBreak
    let space = ''
    if (text.startsWith(' ')) {
      space = ' '
    }
    let markdown_text = configured_md.render(text).trimEnd()
    if (markdown_text.endsWith('<br>')) {
      markdown_text = markdown_text.substring(0, markdown_text.length - 4)
    }
    markdown_text = space + markdown_text
    return markdown_text
  }
}

function pathfinder_actions(state, silent) {
  if (state.src.charAt(state.pos) !== '[') {
    return false
  }
  const actions = {
    '[#]': 'One Action',
    '[##]': 'Two Actions',
    '[###]': 'Three Actions',
    '[@]': 'Reaction',
    '[-]': 'Free Action',
  }
  var endPos = state.pos
  var tag = null
  var tag_data = '['
  while (!tag) {
    endPos += 1
    if (endPos > state.src.length) {
      return false
    }
    if (['#', '@', '-'].indexOf(state.src.charAt(endPos)) > -1) {
      tag_data = tag_data + state.src.charAt(endPos)
    } else if (state.src.charAt(endPos) === ']') {
      tag_data = tag_data + state.src.charAt(endPos)
      tag = actions[tag_data]
    } else {
      return false
    }
  }
  if (!silent) {
    const token = state.push('action', 'img', 0)
    token.attrs = [
      ['src', get_action_image(tag)],
      ['alt', tag],
      ['height', 15],
    ]
  }
  state.pos = endPos + 1
  return true // without it markdown-it adds the next character, "undefined" at the text's end
}

function actions_plugin(md, scheme) {
  md.inline.ruler.after('entity', 'pathfinder_actions', pathfinder_actions)
}

// Focusable itself: Chrome won't scroll one by keyboard if it holds a link or button.
function scroll_tables_plugin(md) {
  md.renderer.rules.table_open = () => '<div class="Markdown__table" tabindex="0" role="group" aria-label="Table"><table>\n'
  md.renderer.rules.table_close = () => '</table></div>\n'
}

function get_action_image(action_name) {
  let images = {
    'Free Action':
      'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPCEtLSBDcmVhdGVkIHdpdGggSW5rc2NhcGUgKGh0dHA6Ly93d3cuaW5rc2NhcGUub3JnLykgLS0+Cjxzdmcgd2lkdGg9IjUwIiBoZWlnaHQ9IjUwIiB2ZXJzaW9uPSIxLjEiIHZpZXdCb3g9IjAgMCAxMy4yMjkgMTMuMjI5IiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgogPHBhdGggdHJhbnNmb3JtPSJyb3RhdGUoLTQ1KSIgZD0ibTQuNjc3MiA0LjY3NzItOS4zNTQ0LTJlLTcgLTJlLTcgOS4zNTQ0aDkuMzU0NHptLTAuOTM1NDQgMC45MzU0NC0xZS03IDcuNDgzNWgtNy40ODM1bDFlLTcgLTMuNzQxOCAzLjc0MTggMWUtNyA2LjUzMDZlLTggLTMuNzQxOHoiIGZpbGw9IiNmZmYiIHN0cm9rZS13aWR0aD0iMCIvPgo8L3N2Zz4K',
    Reaction:
      'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPHN2ZyB3aWR0aD0iNTAiIGhlaWdodD0iNTAiIHZlcnNpb249IjEuMSIgdmlld0JveD0iMCAwIDUwIDUwIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgogPGcgY2xhc3M9IiIgdHJhbnNmb3JtPSJtYXRyaXgoMCAuMTAyNDIgLS4xMDIxNCAwIDUxLjQ1NSAtMi4wOTMpIiBmaWxsPSIjZmZmIiBzdHJva2U9IiNmZmYiPgogIDxwYXRoIGQ9Im0yMzcuMTMgMTguMjgzYy01MS43NDggMC05OS4xODMgMjcuNTgtMTM2LjA3IDczLjM5NSAxMS45NDYtNi45NyAyNC41MjYtMTEuOTAzIDM3LjUxLTE0Ljc2IDguOTUyLTEuOTcgMTguMDYyLTIuOTYgMjcuMjUtMyAyNy41NjItMC4xMjMgNTUuODI0IDguMjgzIDgyLjYzNiAyNC4zMTggNzAuODI4IDQyLjM2MiAxMzIuNTggMTM3LjQ1IDE1My43IDI3NS4xOGwtNDkuNDQgMTIuNjM3IDc0LjMzIDEwOS43NCA3NC4zMjctMTQ3LjczLTUxLjg0IDEzLjI1YzAuNTY0LTguNTM0IDAuOS0xNy4xNiAwLjktMjUuOTA1IDAtMTc1LjA5LTk1Ljg0Ny0zMTcuMTItMjEzLjMxLTMxNy4xMmgtMmUtM3ptLTcxLjE2NSA3NC4zMDVjLTcuOTI0IDAuMDQtMTUuNzM0IDAuOS0yMy4zNzUgMi41ODItMzAuNDcgNi43MDUtNTguNzg1IDI2LjQ4LTgxLjM1NiA2MS44OS0yMy4yMzggNTAuODItMzYuODM0IDExMi4yMi0zNi44MzQgMTc4LjM0IDAgMTUuOTgzIDEuMzUgMzEuMzc4IDIuODgzIDQ2LjczIDE0LjM4Ny0xMzUuMSA5Mi43MDItMjM4LjYyIDE4Ny4zNi0yMzguNjIgMzQuNzEzIDAgNjcuMTc3IDEzLjk3NiA5NS4wODMgMzguMzM0LTIxLjYwOC0yOS45NjgtNDUuOTE1LTUyLjY1LTcwLjg2My02Ny41Ny0yNC4zMzctMTQuNTU2LTQ5LjEzLTIxLjgxLTcyLjkwMi0yMS42ODh6IiBmaWxsPSIjZmZmIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iOCIvPgogPC9nPgo8L3N2Zz4K',
    'One Action':
      'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPCEtLSBDcmVhdGVkIHdpdGggSW5rc2NhcGUgKGh0dHA6Ly93d3cuaW5rc2NhcGUub3JnLykgLS0+Cjxzdmcgd2lkdGg9IjUwIiBoZWlnaHQ9IjUwIiB2ZXJzaW9uPSIxLjEiIHZpZXdCb3g9IjAgMCAxMy4yMjkgMTMuMjI5IiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgogPHJlY3QgdHJhbnNmb3JtPSJyb3RhdGUoLTQ1KSIgeD0iLTQuNjc3MiIgeT0iNC42NzcyIiB3aWR0aD0iOS4zNTQ0IiBoZWlnaHQ9IjkuMzU0NCIgZmlsbD0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSIwIi8+Cjwvc3ZnPgo=',
    'Two Actions':
      'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPCEtLSBDcmVhdGVkIHdpdGggSW5rc2NhcGUgKGh0dHA6Ly93d3cuaW5rc2NhcGUub3JnLykgLS0+Cjxzdmcgd2lkdGg9Ijc1IiBoZWlnaHQ9IjUwIiB2ZXJzaW9uPSIxLjEiIHZpZXdCb3g9IjAgMCAxOS44NDQgMTMuMjI5IiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciPgogPGcgc3Ryb2tlLXdpZHRoPSIwIj4KICA8cmVjdCB0cmFuc2Zvcm09InJvdGF0ZSgtNDUpIiB4PSI0LjcyMDJlLTciIHk9IjkuMzU0NCIgd2lkdGg9IjkuMzU0NCIgaGVpZ2h0PSI5LjM1NDQiIGZpbGw9IiNjY2MiLz4KICA8cmVjdCB0cmFuc2Zvcm09InJvdGF0ZSgtNDUpIiB4PSItNC42NzcyIiB5PSI0LjY3NzIiIHdpZHRoPSI5LjM1NDQiIGhlaWdodD0iOS4zNTQ0IiBmaWxsPSIjZmZmIi8+CiA8L2c+Cjwvc3ZnPgo=',
    'Three Actions':
      'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBlbmNvZGluZz0iVVRGLTgiPz4KPCEtLSBDcmVhdGVkIHdpdGggSW5rc2NhcGUgKGh0dHA6Ly93d3cuaW5rc2NhcGUub3JnLykgLS0+Cjxzdmcgd2lkdGg9IjEwMCIgaGVpZ2h0PSI1MCIgdmVyc2lvbj0iMS4xIiB2aWV3Qm94PSIwIDAgMjYuNDU4IDEzLjIyOSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KIDxnIHN0cm9rZS13aWR0aD0iMCI+CiAgPHJlY3QgdHJhbnNmb3JtPSJyb3RhdGUoLTQ1KSIgeD0iNC42NzcyIiB5PSIxNC4wMzIiIHdpZHRoPSI5LjM1NDQiIGhlaWdodD0iOS4zNTQ0IiBmaWxsPSIjYWFhIi8+CiAgPHJlY3QgdHJhbnNmb3JtPSJyb3RhdGUoLTQ1KSIgeD0iNC43MjAyZS03IiB5PSI5LjM1NDQiIHdpZHRoPSI5LjM1NDQiIGhlaWdodD0iOS4zNTQ0IiBmaWxsPSIjY2NjIi8+CiAgPHJlY3QgdHJhbnNmb3JtPSJyb3RhdGUoLTQ1KSIgeD0iLTQuNjc3MiIgeT0iNC42NzcyIiB3aWR0aD0iOS4zNTQ0IiBoZWlnaHQ9IjkuMzU0NCIgZmlsbD0iI2ZmZiIvPgogPC9nPgo8L3N2Zz4K',
  }
  return images[action_name]
}

// Private-use characters that mark an edit's span in the source, as rendering moves offsets.
export const MARKS = /[\uE000\uE001]/

// Swaps the marks for the button and highlight that Editable and Changed (Changed.js)
// render; keep the two alike.
function injectEdits(html, edits, changedPaths) {
  let i = 0
  const close = []
  // A line may break on either side of a button; keep "(DC 22)" together.
  html = html.replace(/([^\s<>\uE000\uE001]*)(\uE000[^\uE001]*\uE001)([^\s<>\uE000\uE001]*)/g, (all, before, edit, after) =>
    (before || after ? `<span class="Markdown__joined">${all}</span>` : all))
  return html.replace(/[\uE000\uE001]/g, (c) => {
    if (c === '\uE001') return close.pop()
    const { path, label } = edits[i++]
    const changed = isPathChanged(changedPaths, path)
    const sources = changed ? changeSources(changedPaths, path) : []
    const title = `Modified by ${sources.length > 0 ? sources.join(', ') : 'template'}`
    close.push(`${label ? '</button>' : ''}${changed ? '</span>' : ''}`)
    return `${changed ? `<span class="Monster__changed" title="${escapeHtml(title)}">` : ''}${label ? `<button type="button" class="Monster__edit" data-edit="${escapeHtml(path)}" aria-label="${escapeHtml(label)}" aria-haspopup="dialog" aria-expanded="false">` : ''}`
  })
}

// Most tables in the data have a blank header row, with the headings as the first body
// row. Make those the header, unless the row opens with a roll ("1–45"): that's data.
// A heading may break after a slash, so "Healing/Resistance" fits a phone.
export const headTables = (text) =>
  text.replace(/^(\|(?: +\|)+)\n(\|(?: *:?-+:? *\|)+)\n(\|.*)$/gm, (all, blank, rule, row) =>
    row.split('|').length !== blank.split('|').length || /^\|[\s*]*\d+([–-]\d+)?[\s*]*\|/.test(row)
      ? all : `${row.replace(/([ |*][a-z]+\/)(?=[a-z]+\** *\|)/gi, '$1\u200B')}\n${rule}`)

// Markdown renders GM/creature text. Default is inline (a <span>, paragraph tags
// stripped) — right for the short flavor strings inside a stat block. Pass
// block for multi-paragraph prose (an encounter description): a <div> that keeps
// paragraphs and headings via the full block renderer.
//
// links (the text's own links array): when the consumer passed get or onOpenLink,
// the first mention of each condition, spell or skill becomes a button that opens it.
//
// edits ({ path, label, start, end }, offsets into text): those characters become the
// same edit button as Changed's, with its highlight. Without a label they get only the
// highlight, if path changed. They must be in range, not overlap,
// and text must hold no MARKS.
const Markdown = ({ text, block = false, links, edits = [] }) => {
  const display = useDisplay()
  const { onOpenLink, rules, onEdit, editing, changedPaths } = display
  const id = useId()
  const openable = text && links ? links.filter(openableFrom(display)) : []
  let html = ''
  if (text) {
    const marked = [...edits].sort((a, b) => b.start - a.start)
      .reduce((t, { start, end }) => `${t.slice(0, start)}\uE000${t.slice(start, end)}\uE001${t.slice(end)}`, text)
    const source = headTables(marked)
    html = joinSigns(block ? markdown(source) : markdown_inline(source)) // kmlf
    if (edits.length > 0) html = injectEdits(html, [...edits].sort((a, b) => a.start - b.start), changedPaths)
    if (openable.length > 0) html = injectLinks(html, openable)
  }
  const count = openable.length
  const close = rules?.close
  const targets = openable.map(ruleKey).join()
  // New HTML has new buttons, and new links other rules, so the boxes under the old ones go.
  useEffect(() => () => { for (let i = 0; i < count; i++) close?.(`${id}${i}`) }, [close, id, count, html, targets])
  if (!text) {
    return null
  }
  // Set on the element: in the HTML, opening the editor would replace the button and drop its focus.
  // Not on buttons in a rule's box, which can sit inside this text.
  const own = (b, el) => b.closest('.Markdown') === el
  const expand = edits.length > 0 || (rules && count > 0) ? (el) => el?.querySelectorAll('[data-edit], [data-link]').forEach((b) => {
    if (!own(b, el)) return
    if (b.hasAttribute('data-edit')) return b.setAttribute('aria-expanded', String(editing === b.getAttribute('data-edit')))
    if (!rules) return
    const rule = `${id}${b.getAttribute('data-link')}`
    b.setAttribute('aria-expanded', String(rules.isOpen(rule)))
    if (rules.isOpen(rule)) b.setAttribute('aria-controls', `${rule}-rule`)
    else b.removeAttribute('aria-controls')
  }) : undefined
  let onClick
  if (count > 0 || edits.length > 0) {
    onClick = (e) => {
      const b = e.target.closest && e.target.closest('[data-link], [data-edit]')
      if (!b || !own(b, e.currentTarget)) return
      if (b.hasAttribute('data-edit')) return onEdit(b.getAttribute('data-edit'))
      const i = b.getAttribute('data-link')
      if (rules) rules.toggle(`${id}${i}`, openable[Number(i)], b)
      else onOpenLink(linkPayload(openable[Number(i)]))
    }
  }
  const Tag = block ? 'div' : 'span'
  return (
    <Tag
      ref={expand}
      className={block ? 'Markdown Markdown--block' : 'Markdown'}
      onClick={onClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}

Markdown.propTypes = {
  text: PropTypes.string,
  block: PropTypes.bool,
  links: PropTypes.array,
  edits: PropTypes.array,
}

export { markdown, markdown_inline }
export default Markdown
