import { marked } from 'marked'
import DOMPurify from 'dompurify'

// breaks: einfacher Zeilenumbruch im Liedtext = neue Zeile (nicht nur Leerzeichen)
export function safeMarkdown(text) {
  return DOMPurify.sanitize(marked.parse(text ?? '', { breaks: true }))
}
