import { FormEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, LifeBuoy, MessageCircle, Send, X } from 'lucide-react'
import '../../styles/support-chat.css'

type Reply = { id: number; from: 'visitor' | 'assistant'; text: string; link?: { label: string; href: string } }

const starter: Reply = {
  id: 1,
  from: 'assistant',
  text: 'Hi, I can point you to sign-in and help with the current Designify workflow. Please don’t send passwords or access tokens here.',
}

function answerQuestion(raw: string): Omit<Reply, 'id' | 'from'> {
  const question = raw.toLowerCase()
  if (/\b(sign ?in|log ?in|login|account|remember me)\b/.test(question)) {
    return { text: 'Open the sign-in page and use the email and password for your account. “Remember me” keeps your session on this device. If you used Google or Discord to create the account, choose the same provider.' , link: { label: 'Go to sign in', href: '/login' } }
  }
  if (/\b(sign ?up|register|create account|new account)\b/.test(question)) {
    return { text: 'Create an account with your name, email, and a password of at least 8 characters. You can also use an enabled social sign-in provider.', link: { label: 'Create an account', href: '/signup' } }
  }
  if (/\b(forgot|reset|change)\b/.test(question) && /password|credential|email/.test(question)) {
    return { text: 'Password reset isn’t currently available in the app. Contact the team and include the email on your account. Never send your password.', link: { label: 'Contact support', href: '/contact' } }
  }
  if (/\b(google|discord|social|oauth)\b/.test(question)) {
    return { text: 'Choose Google or Discord on the sign-in screen. Social sign-in only works when that provider is configured for this deployment. If you originally registered with one, use that same provider.', link: { label: 'Open sign in', href: '/login' } }
  }
  if (/\b(figma|import|token|file key)\b/.test(question)) {
    return { text: 'In your workspace, connect Figma with a personal access token, then paste a Figma file link or file key. The import adds the file to your workspace so you can inspect its frames, components, colors, and type styles.', link: { label: 'Open workspace', href: '/dashboard' } }
  }
  if (/\b(code|generate|component|react|export|download)\b/.test(question)) {
    return { text: 'Open an imported Figma project, select a frame, and continue to code generation. The generator supports React, Next.js, and HTML output; available options depend on the project and generation settings.', link: { label: 'View documentation', href: '/docs' } }
  }
  if (/\b(image|screenshot|upload|format|png|jpg|webp)\b/.test(question)) {
    return { text: 'The current workspace flow is centered on Figma file imports. For supported image inputs and the latest workflow guidance, check the documentation.', link: { label: 'Read the docs', href: '/docs' } }
  }
  if (/\b(contact|support|person|help)\b/.test(question)) {
    return { text: 'For an account-specific issue or a question this helper can’t answer, send the team a note through the contact page.', link: { label: 'Contact the team', href: '/contact' } }
  }
  return { text: 'I can help with sign-in, account creation, password questions, Figma imports, and code generation. Choose a topic below or contact the team for anything account-specific.', link: { label: 'Browse documentation', href: '/docs' } }
}

const suggestions = ['I need to sign in', 'How do I import Figma?', 'I forgot my password']

export default function SupportChatWidget() {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [messages, setMessages] = useState<Reply[]>([starter])
  const feedRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight, behavior: 'smooth' })
    inputRef.current?.focus()
  }, [open, messages])

  function sendMessage(value: string) {
    const text = value.trim()
    if (!text) return
    const userMessage: Reply = { id: Date.now(), from: 'visitor', text }
    const assistantMessage: Reply = { ...answerQuestion(text), id: Date.now() + 1, from: 'assistant' }
    setMessages((current) => [...current, userMessage, assistantMessage])
    setDraft('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    sendMessage(draft)
  }

  return (
    <div className="support-chat-root">
      {open && <section className="support-chat-panel" aria-label="Designify help chat">
        <header className="support-chat-header"><span className="support-chat-mark"><LifeBuoy size={17}/></span><div><b>Designify help</b><small>Account & product guide</small></div><button onClick={() => setOpen(false)} aria-label="Close help chat"><X size={17}/></button></header>
        <div className="support-chat-notice">Helpful guide · Never share passwords or access tokens</div>
        <div className="support-chat-feed" ref={feedRef} aria-live="polite">
          {messages.map((message) => <div className={`support-chat-message ${message.from}`} key={message.id}><p>{message.text}</p>{message.link && <Link to={message.link.href} onClick={() => setOpen(false)}>{message.link.label}<ArrowRight size={13}/></Link>}</div>)}
          {messages.length === 1 && <div className="support-chat-suggestions">{suggestions.map((suggestion) => <button key={suggestion} onClick={() => sendMessage(suggestion)}>{suggestion}<ArrowRight size={12}/></button>)}</div>}
        </div>
        <form className="support-chat-compose" onSubmit={submit}><input ref={inputRef} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Ask about sign-in or the app…" aria-label="Ask a support question" maxLength={400}/><button type="submit" disabled={!draft.trim()} aria-label="Send question"><Send size={15}/></button></form>
      </section>}
      <button className={`support-chat-launcher ${open ? 'is-open' : ''}`} onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? 'Close help chat' : 'Open help chat'}>{open ? <X size={20}/> : <><MessageCircle size={18}/><span>Help</span></>}</button>
    </div>
  )
}
