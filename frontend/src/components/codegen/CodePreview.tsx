import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'
import {
  Code2, Copy, Download, Files, Maximize2, Minimize2, Monitor, PanelLeftClose,
  PanelLeftOpen, Play, Plus, RefreshCw, Save, Search, Smartphone, Tablet,
  Trash2, X, Redo2, Ruler, Undo2, Image as ImageIcon, Palette,
} from 'lucide-react'
import { getFileLanguage, saveBlobAsFile } from '../../api/codeGeneration'
import type { FileEntry } from './componentSynthesizer'
import type { ColorDetail, FigmaLayerNode, ImageDetail, TypographyDetail } from '../../api/figma'
const SandpackPanel = lazy(() => import('./SandpackPanel'))

const MonacoEditor = lazy(() => import('@monaco-editor/react'))

type WorkspaceView = 'split' | 'preview' | 'code' | 'design' | 'compare'
type Layer = { id: string; name: string; type: string; children_count?: number; children?: Layer[]; width?: number | null; height?: number | null; truncated?: boolean }

interface Props {
  files: FileEntry[]
  projectVersionId?: string
  onFilesChange: (files: FileEntry[]) => void
  onSave?: (files: FileEntry[]) => void
  saving?: boolean
  onAskAI?: (prompt: string, filePath?: string, problems?: string[]) => void
  aiProposal?: FileEntry[] | null
  onAcceptAI?: () => void
  onRejectAI?: () => void
  onUndoAI?: () => void
  aiUndoAvailable?: boolean
  onRefresh?: () => void
  refreshing?: boolean
  frames?: Layer[]
  components?: Layer[]
  layerTree?: FigmaLayerNode[]
  assets?: ImageDetail[]
  colorTokens?: ColorDetail[]
  typographyTokens?: TypographyDetail[]
  renderedAssets?: Record<string, string>
  selectedFrameId?: string | null
  originalFrameUrl?: string | null
  onSelectFrame?: (id: string) => void
  onRenderAsset?: (id: string) => void
}

const panelButton = 'inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-xs text-slate-300 transition-colors hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-50'
const activeButton = 'bg-[#4b5542] text-white border-[#77846a]'

function pathLanguage(path: string) {
  const language = getFileLanguage(path)
  return language === 'tsx' ? 'typescript' : language
}

function lineDiff(before: string, after: string) {
  const oldLines = before.split('\n')
  const newLines = after.split('\n')
  let prefix = 0
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) prefix += 1
  let suffix = 0
  while (suffix < oldLines.length - prefix && suffix < newLines.length - prefix
    && oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]) suffix += 1
  return {
    removed: oldLines.slice(prefix, oldLines.length - suffix),
    added: newLines.slice(prefix, newLines.length - suffix),
  }
}

export function CodePreview({
  files, projectVersionId, onFilesChange, onSave, saving = false, onAskAI, onRefresh,
  aiProposal, onAcceptAI, onRejectAI, onUndoAI, aiUndoAvailable = false, refreshing = false, frames = [], components = [], layerTree = [], assets = [], colorTokens = [], typographyTokens = [], renderedAssets = {}, selectedFrameId, originalFrameUrl,
  onSelectFrame, onRenderAsset,
}: Props) {
  const [view, setView] = useState<WorkspaceView>(() => {
    const stored = localStorage.getItem('desinify:workspace:view')
    return ['split', 'preview', 'code', 'design', 'compare'].includes(stored ?? '') ? stored as WorkspaceView : 'split'
  })
  const [sideTab, setSideTab] = useState<'files' | 'layers' | 'assets'>('files')
  const [showExplorer, setShowExplorer] = useState(() => localStorage.getItem('desinify:workspace:explorer') !== 'closed')
  const [explorerWidth, setExplorerWidth] = useState(() => Number(localStorage.getItem('desinify:workspace:explorerWidth')) || 254)
  const [search, setSearch] = useState('')
  const [selectedPath, setSelectedPath] = useState<string | null>(null)
  const [openPaths, setOpenPaths] = useState<string[]>([])
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile' | 'custom'>(() => (localStorage.getItem('desinify:workspace:viewport') as 'desktop' | 'tablet' | 'mobile' | 'custom') || 'desktop')
  const [customWidth, setCustomWidth] = useState(() => Number(localStorage.getItem('desinify:workspace:customWidth')) || 1024)
  const [customHeight, setCustomHeight] = useState(() => Number(localStorage.getItem('desinify:workspace:customHeight')) || 768)
  const [zoom, setZoom] = useState(100)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showPalette, setShowPalette] = useState(false)
  const [paletteQuery, setPaletteQuery] = useState('')
  const [showConsole, setShowConsole] = useState(false)
  const [outputTab, setOutputTab] = useState<'output' | 'problems'>('output')
  const [problemMessages, setProblemMessages] = useState<string[]>([])
  const [outputHeight, setOutputHeight] = useState(() => Number(localStorage.getItem('desinify:workspace:outputHeight')) || 176)
  const [ask, setAsk] = useState('')
  const [copyLabel, setCopyLabel] = useState('Copy')
  const [tree, setTree] = useState<Record<string, boolean>>({})
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(selectedFrameId ?? null)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)
  const [splitRatio, setSplitRatio] = useState(() => Number(localStorage.getItem('desinify:workspace:splitRatio')) || 54)
  const savedFilesRef = useRef({ versionId: projectVersionId, contents: new Map(files.map((file) => [file.path, file.content])) })
  const editorRef = useRef<{ getAction: (name: string) => { run: () => void } | null; trigger: (source: string, action: string, payload: unknown) => void } | null>(null)

  const selected = files.find((file) => file.path === selectedPath) ?? null
  const visibleFiles = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return needle ? files.filter((file) => file.path.toLowerCase().includes(needle)) : files
  }, [files, search])
  const dirty = useMemo(() => {
    const saved = savedFilesRef.current
    if (saved.versionId !== projectVersionId) return false
    return files.length !== saved.contents.size || files.some((file) => saved.contents.get(file.path) !== file.content)
  }, [files, projectVersionId])

  useEffect(() => {
    if (projectVersionId !== savedFilesRef.current.versionId) {
      savedFilesRef.current = { versionId: projectVersionId, contents: new Map(files.map((file) => [file.path, file.content])) }
    }
  }, [files, projectVersionId])

  useEffect(() => {
    if (files.length === 0) {
      setSelectedPath(null)
      setOpenPaths([])
      return
    }
    if (!selectedPath || !files.some((file) => file.path === selectedPath)) {
      const first = files.find((file) => /(^|\/)App\.(tsx|jsx|ts|js)$/.test(file.path)) ?? files[0]
      setSelectedPath(first.path)
      setOpenPaths((paths) => paths.includes(first.path) ? paths : [...paths, first.path])
    }
    setOpenPaths((paths) => paths.filter((path) => files.some((file) => file.path === path)))
  }, [files, selectedPath])

  useEffect(() => {
    localStorage.setItem('desinify:workspace:explorer', showExplorer ? 'open' : 'closed')
  }, [showExplorer])

  useEffect(() => {
    localStorage.setItem('desinify:workspace:explorerWidth', String(explorerWidth))
  }, [explorerWidth])

  useEffect(() => {
    localStorage.setItem('desinify:workspace:splitRatio', String(splitRatio))
  }, [splitRatio])

  useEffect(() => {
    localStorage.setItem('desinify:workspace:viewport', viewport)
    localStorage.setItem('desinify:workspace:customWidth', String(customWidth))
    localStorage.setItem('desinify:workspace:customHeight', String(customHeight))
  }, [viewport, customWidth, customHeight])

  useEffect(() => {
    localStorage.setItem('desinify:workspace:view', view)
    localStorage.setItem('desinify:workspace:outputHeight', String(outputHeight))
  }, [view, outputHeight])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (showPalette) { setShowPalette(false); return }
        if (isFullscreen) setIsFullscreen(false)
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteQuery('')
        setShowPalette((open) => !open)
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        onRefresh?.()
      }
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        setSideTab('files')
        setShowExplorer(true)
        window.setTimeout(() => document.querySelector<HTMLInputElement>('[data-workspace-search]')?.focus(), 0)
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        onSave?.(files)
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault()
        setShowExplorer((open) => !open)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [files, isFullscreen, onSave, onRefresh, showPalette])

  const updateFile = useCallback((path: string, content: string) => {
    onFilesChange(files.map((file) => file.path === path ? { ...file, content } : file))
  }, [files, onFilesChange])

  const selectFile = (path: string) => {
    setSelectedPath(path)
    setOpenPaths((paths) => paths.includes(path) ? paths : [...paths, path])
  }

  const copyCurrentFile = async () => {
    if (!selected) return
    try {
      await navigator.clipboard.writeText(selected.content)
      setCopyLabel('Copied')
      window.setTimeout(() => setCopyLabel('Copy'), 1400)
    } catch {
      setCopyLabel('Clipboard unavailable')
      window.setTimeout(() => setCopyLabel('Copy'), 1800)
    }
  }

  const downloadCurrentFile = () => {
    if (!selected) return
    saveBlobAsFile(new Blob([selected.content], { type: 'text/plain;charset=utf-8' }), selected.path.split('/').pop() || 'source.txt')
  }

  const createFile = () => {
    const path = window.prompt('New file path (for example src/components/Card.tsx)')?.trim()
    if (!path) return
    if (path.startsWith('/') || path.split(/[\\/]/).some((part) => !part || part === '.' || part === '..') || files.some((file) => file.path === path)) {
      window.alert('Enter a unique project-relative path without . or .. segments.')
      return
    }
    const next = [...files, { path, content: '' }]
    onFilesChange(next)
    selectFile(path)
  }

  const deleteCurrentFile = () => {
    if (!selected) return
    if (!window.confirm(`Delete ${selected.path}? This change will need to be saved.`)) return
    const next = files.filter((file) => file.path !== selected.path)
    onFilesChange(next)
    setOpenPaths((paths) => paths.filter((path) => path !== selected.path))
    setSelectedPath(next[0]?.path ?? null)
  }

  const toggleFullscreen = async () => {
    if (!isFullscreen && workspaceRef.current?.requestFullscreen) {
      try { await workspaceRef.current.requestFullscreen() } catch { /* keep the workspace usable without fullscreen */ }
    } else if (document.fullscreenElement) {
      await document.exitFullscreen()
    }
  }

  useEffect(() => {
    const onFullscreenChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange)
  }, [])

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const move = (moveEvent: PointerEvent) => {
      const width = Math.min(420, Math.max(200, moveEvent.clientX))
      setExplorerWidth(width)
    }
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
  }

  const startSplitResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const bounds = mainRef.current?.getBoundingClientRect()
    if (!bounds) return
    const move = (moveEvent: PointerEvent) => setSplitRatio(Math.max(32, Math.min(68, ((moveEvent.clientX - bounds.left) / bounds.width) * 100)))
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
  }

  const startOutputResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const move = (moveEvent: PointerEvent) => setOutputHeight(Math.max(112, Math.min(440, window.innerHeight - moveEvent.clientY)))
    const stop = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', stop)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
  }

  const renameCurrentFile = () => {
    if (!selected) return
    const nextPath = window.prompt('Rename project file', selected.path)?.trim()
    if (!nextPath || nextPath === selected.path) return
    if (nextPath.startsWith('/') || nextPath.split(/[\\/]/).some((part) => !part || part === '.' || part === '..') || files.some((file) => file.path === nextPath)) {
      window.alert('Enter a unique project-relative path without . or .. segments.')
      return
    }
    onFilesChange(files.map((file) => file.path === selected.path ? { ...file, path: nextPath } : file))
    setSelectedPath(nextPath)
    setOpenPaths((paths) => paths.map((path) => path === selected.path ? nextPath : path))
  }

  const folders = useMemo(() => {
    const result = new Set<string>()
    for (const file of visibleFiles) {
      const parts = file.path.split('/')
      for (let index = 1; index < parts.length; index += 1) result.add(parts.slice(0, index).join('/'))
    }
    return [...result].sort((a, b) => a.localeCompare(b))
  }, [visibleFiles])

  const layerMatches = (node: Layer): boolean => !search.trim()
    || node.name.toLowerCase().includes(search.toLowerCase())
    || node.type.toLowerCase().includes(search.toLowerCase())
    || (node.children ?? []).some(layerMatches)

  const renderLayerNode = (node: Layer, depth = 0): ReactNode => {
    if (!layerMatches(node)) return null
    const children = node.children ?? []
    const isOpen = Boolean(search.trim()) || (tree[node.id] ?? depth < 1)
    const type = node.type.toUpperCase()
    const isFrame = type === 'FRAME' || type === 'CANVAS' || type === 'COMPONENT_SET'
    const isComponent = type === 'COMPONENT' || type === 'INSTANCE'
    const selectedLayer = selectedLayerId === node.id || selectedFrameId === node.id
    return (
      <div key={node.id}>
        <div className={`flex min-h-7 items-start rounded ${selectedLayer ? 'bg-[#3b4033] text-white' : 'text-[#aaa69b] hover:bg-white/5 hover:text-white'}`}>
          <button className="w-5 shrink-0 py-1.5 text-center text-[#8d987b]" aria-label={isOpen ? `Collapse ${node.name}` : `Expand ${node.name}`} onClick={() => setTree((current) => ({ ...current, [node.id]: !isOpen }))}>{children.length ? (isOpen ? '▾' : '▸') : ''}</button>
          <button className="flex min-w-0 flex-1 items-start gap-1.5 py-1.5 pr-1 text-left" style={{ paddingLeft: Math.min(depth, 12) * 9 }} onClick={() => {
            setSelectedLayerId(node.id)
            if (isFrame || isComponent) onSelectFrame?.(node.id)
            if (isComponent) {
              const normalizedName = node.name.toLowerCase().replace(/[^a-z0-9]/g, '')
              const target = files.find((file) => file.path.toLowerCase().replace(/[^a-z0-9]/g, '').includes(normalizedName))
              if (target) selectFile(target.path)
            }
          }} title={`${node.type} · ${node.children_count ?? children.length} children${node.width && node.height ? ` · ${Math.round(node.width)}×${Math.round(node.height)}` : ''}`}>
            <span className={`mt-0.5 w-3 shrink-0 text-center ${isComponent ? 'text-[#d6a582]' : isFrame ? 'text-[#b4d265]' : 'text-[#9b9a91]'}`}>{type === 'TEXT' ? 'T' : isComponent ? '◈' : isFrame ? '▧' : '·'}</span>
            <span className="min-w-0 flex-1"><span className="block truncate">{node.name}</span>{(node.children_count ?? children.length) > 0 && <span className="block text-[9px] text-[#817d72]">{node.type} · {node.children_count ?? children.length} children</span>}</span>
          </button>
        </div>
        {isOpen && children.filter(layerMatches).map((child) => renderLayerNode(child, depth + 1))}
        {isOpen && node.truncated && <div className="px-7 py-1 text-[10px] text-[#817d72]">More layers omitted from this large import.</div>}
      </div>
    )
  }

  const language = selected ? pathLanguage(selected.path) : 'typescript'
  const hasPreviewableProject = files.some((file) => /(^|\/)package\.json$/.test(file.path))
    || files.some((file) => /(^|\/)index\.html$/.test(file.path))
    || files.some((file) => /(^|\/)src\/(App|main|index)\.(tsx|jsx|ts|js)$/.test(file.path))
  const changedProposalFiles = aiProposal?.filter((file) => files.find((current) => current.path === file.path)?.content !== file.content) ?? []
  const removedProposalFiles = files.filter((file) => !aiProposal?.some((candidate) => candidate.path === file.path))
  const commands = [
    { label: 'Split view', action: () => setView('split') },
    { label: 'Preview only', action: () => setView('preview') },
    { label: 'Code only', action: () => setView('code') },
    { label: 'Design view', action: () => setView('design') },
    { label: 'Compare design', action: () => setView('compare') },
    { label: 'Toggle Figma explorer', action: () => setShowExplorer((open) => !open) },
    { label: 'Save project', action: () => onSave?.(files) },
    { label: 'Generate code', action: () => onRefresh?.() },
    { label: 'Show build output', action: () => { setOutputTab('output'); setShowConsole(true) } },
  ].filter((command) => command.label.toLowerCase().includes(paletteQuery.toLowerCase()))

  return (
    <div ref={workspaceRef} className="relative flex h-full min-h-0 flex-col overflow-hidden bg-[#171714] text-[#eeeae0]">
        <header className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#201f1b] px-3 py-1.5">
          <div className="flex items-center gap-2">
            <button className={panelButton} onClick={() => setShowExplorer((open) => !open)} title="Toggle explorer (Ctrl+B)">
              {showExplorer ? <PanelLeftClose size={14} /> : <PanelLeftOpen size={14} />}
              <span>Explorer</span>
            </button>
            <button className={panelButton} onClick={() => { setPaletteQuery(''); setShowPalette(true) }} title="Open command palette (Ctrl+K)">⌕<span>Command</span></button>
            <span className="hidden text-xs text-[#aaa69b] sm:inline">{files.length} project files</span>
            {files.length > 0 && <span className={`text-[11px] ${dirty ? 'text-[#e3b77c]' : 'text-[#b4d265]'}`}>{saving ? 'Saving…' : dirty ? 'Unsaved changes' : 'Saved'}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex rounded-md border border-white/10 p-0.5">
              {(['split', 'preview', 'code', 'design', 'compare'] as WorkspaceView[]).map((mode) => (
                <button key={mode} className={`${panelButton} border-0 px-2 py-1 capitalize ${view === mode ? activeButton : ''}`} onClick={() => setView(mode)}>{mode}</button>
              ))}
            </div>
            {(view === 'split' || view === 'preview' || view === 'compare') && (
              <div className="flex items-center gap-1">
                {([['desktop', Monitor], ['tablet', Tablet], ['mobile', Smartphone], ['custom', Ruler]] as const).map(([mode, Icon]) => (
                  <button key={mode} aria-label={`${mode} viewport`} title={`${mode} viewport`} className={`${panelButton} px-2 ${viewport === mode ? activeButton : ''}`} onClick={() => setViewport(mode)}><Icon size={14} /></button>
                ))}
                {viewport === 'custom' && <div className="flex items-center gap-1 text-[10px]"><input aria-label="Custom viewport width" type="number" min="240" max="3840" value={customWidth} onChange={(event) => setCustomWidth(Math.max(240, Math.min(3840, Number(event.target.value) || 240)))} className="h-7 w-16 rounded border border-white/10 bg-[#201f1b] px-1.5"/><span>×</span><input aria-label="Custom viewport height" type="number" min="320" max="2160" value={customHeight} onChange={(event) => setCustomHeight(Math.max(320, Math.min(2160, Number(event.target.value) || 320)))} className="h-7 w-16 rounded border border-white/10 bg-[#201f1b] px-1.5"/></div>}
                <select aria-label="Preview zoom" className="h-7 rounded-md border border-white/10 bg-[#201f1b] px-1.5 text-xs" value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
                  {[50, 75, 90, 100, 125].map((amount) => <option key={amount} value={amount}>{amount}%</option>)}
                </select>
              </div>
            )}
            {onRefresh && <button className={panelButton} onClick={onRefresh} disabled={refreshing} title="Generate again"><RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /></button>}
            {selected && <button className={panelButton} onClick={copyCurrentFile} title="Copy current file"><Copy size={14} />{copyLabel}</button>}
            {selected && <button className={panelButton} onClick={() => editorRef.current?.trigger('toolbar', 'undo', null)} title="Undo edit (Ctrl+Z)"><Undo2 size={14} /></button>}
            {selected && <button className={panelButton} onClick={() => editorRef.current?.trigger('toolbar', 'redo', null)} title="Redo edit (Ctrl+Y)"><Redo2 size={14} /></button>}
            {selected && <button className={panelButton} onClick={renameCurrentFile} disabled={saving} title="Rename current file">Rename</button>}
            {selected && <button className={panelButton} onClick={downloadCurrentFile} title="Download current file"><Download size={14} /></button>}
            {selected && <button className={panelButton} onClick={deleteCurrentFile} disabled={saving} title="Delete current file"><Trash2 size={14} /></button>}
            <button className={panelButton} onClick={() => { setOutputTab('output'); setShowConsole((open) => !open) }} title="Toggle build output"><Code2 size={14} />Output</button>
            <button className={panelButton} onClick={() => { setOutputTab('problems'); setShowConsole(true) }} title="Show editor diagnostics"><Code2 size={14} />Problems {problemMessages.length > 0 && `(${problemMessages.length})`}</button>
            {aiUndoAvailable && <button className={panelButton} onClick={onUndoAI} title="Undo the accepted AI change">Undo AI change</button>}
            <button className={`${panelButton} border-[#788567] bg-[#b4d265] text-[#171714] hover:bg-[#c2dd76]`} onClick={() => onSave?.(files)} disabled={saving || files.length === 0} title="Save project (Ctrl+S)"><Save size={14} />Save</button>
            <button className={panelButton} onClick={toggleFullscreen} title="Toggle fullscreen (Escape)">{isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}</button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          {showExplorer && (
            <aside style={{ width: explorerWidth }} className="flex shrink-0 flex-col border-r border-white/10 bg-[#201f1b]">
              <div className="flex h-10 items-center gap-1 border-b border-white/10 px-2">
                <button className={`${panelButton} flex-1 justify-center px-1 ${sideTab === 'files' ? activeButton : ''}`} onClick={() => setSideTab('files')}><Files size={12} />Files</button>
                <button className={`${panelButton} flex-1 justify-center px-1 ${sideTab === 'layers' ? activeButton : ''}`} onClick={() => setSideTab('layers')}><span className="text-[10px]">Layers</span></button>
                <button className={`${panelButton} flex-1 justify-center px-1 ${sideTab === 'assets' ? activeButton : ''}`} onClick={() => setSideTab('assets')}><ImageIcon size={12}/><span className="text-[10px]">Assets</span></button>
                {sideTab === 'files' && <button className="rounded p-1.5 text-[#aaa69b] hover:bg-white/10 hover:text-white disabled:opacity-40" title="Create file" onClick={createFile} disabled={saving}><Plus size={14} /></button>}
              </div>
              <label className="relative m-2 block">
                <Search size={13} className="absolute left-2 top-2 text-[#817d72]" />
                <input data-workspace-search className="h-8 w-full rounded border border-white/10 bg-[#171714] pl-7 pr-2 text-xs outline-none focus:border-[#82916e]" placeholder={sideTab === 'files' ? 'Search files' : sideTab === 'layers' ? 'Search layers' : 'Search assets and tokens'} value={search} onChange={(event) => setSearch(event.target.value)} />
              </label>
              <div className="min-h-0 flex-1 overflow-auto px-1 pb-2 text-xs">
                {sideTab === 'files' ? (
                  files.length ? (
                    <>
                      {[...folders].map((folder) => {
                        const depth = folder.split('/').length - 1
                        const isOpen = tree[folder] ?? true
                        const parent = folder.includes('/') ? folder.slice(0, folder.lastIndexOf('/')) : ''
                        if (parent && tree[parent] === false) return null
                        return <button key={folder} className="flex h-7 w-full items-center gap-1 truncate rounded px-1 text-left text-[#c7c2b6] hover:bg-white/5" style={{ paddingLeft: 6 + depth * 12 }} onClick={() => setTree((current) => ({ ...current, [folder]: !isOpen }))}><span className="text-[#8d987b]">{isOpen ? '▾' : '▸'}</span><span className="truncate">{folder.split('/').pop()}</span></button>
                      })}
                      {visibleFiles.map((file) => {
                        const parent = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : ''
                        if (parent && folders.some((folder) => parent === folder || parent.startsWith(`${folder}/`)) && parent.split('/').some((_part, index, parts) => tree[parts.slice(0, index + 1).join('/')] === false)) return null
                        return <button key={file.path} className={`flex h-7 w-full items-center gap-2 truncate rounded px-2 text-left ${file.path === selectedPath ? 'bg-[#3b4033] text-white' : 'text-[#aaa69b] hover:bg-white/5 hover:text-white'}`} style={{ paddingLeft: 14 + Math.max(0, file.path.split('/').length - 1) * 12 }} onClick={() => selectFile(file.path)}><span className="text-[10px] text-[#b4d265]">{file.path.endsWith('.css') ? '◉' : file.path.endsWith('.json') ? '{}' : '◇'}</span><span className="truncate">{file.path.split('/').pop()}</span></button>
                      })}
                    </>
                  ) : <div className="p-3 text-[#aaa69b]">Generate a project to populate its files.</div>
                ) : sideTab === 'assets' ? (
                  <div className="space-y-4 p-2">
                    <section>
                      <p className="mb-2 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#817d72]"><ImageIcon size={12}/> Images & assets</p>
                      <div className="space-y-1.5">{assets.filter((asset) => !search || `${asset.name} ${asset.type}`.toLowerCase().includes(search.toLowerCase())).map((asset) => (
                        <div key={asset.id} className="flex items-center gap-2 rounded border border-white/5 bg-white/[.02] p-1.5">
                          {renderedAssets[asset.id] ? <img src={renderedAssets[asset.id]} alt={asset.name} className="h-9 w-9 rounded object-cover" /> : <span className="grid h-9 w-9 place-items-center rounded bg-white/5 text-[#817d72]"><ImageIcon size={15}/></span>}
                          <span className="min-w-0 flex-1"><span className="block truncate text-[11px] text-[#d7d3c9]">{asset.name}</span><span className="block text-[9px] text-[#817d72]">{asset.type}{asset.width && asset.height ? ` · ${Math.round(asset.width)}×${Math.round(asset.height)}` : ''}</span></span>
                          {asset.imageRef && <button className="rounded px-1.5 py-1 text-[9px] text-[#b4d265] hover:bg-white/10" onClick={() => onRenderAsset?.(asset.id)}>{renderedAssets[asset.id] ? 'Refresh' : 'Render'}</button>}
                        </div>
                      ))}{!assets.length && <p className="text-[10px] text-[#817d72]">This Figma import has no image assets.</p>}</div>
                    </section>
                    <section>
                      <p className="mb-2 flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#817d72]"><Palette size={12}/> Color tokens</p>
                      <div className="space-y-1">{colorTokens.filter((token) => !search || `${token.name} ${token.hex}`.toLowerCase().includes(search.toLowerCase())).map((token, index) => <div key={`${token.name}-${token.hex}-${index}`} className="flex items-center gap-2 rounded px-1 py-1 text-[10px] text-[#c7c2b6]"><span className="h-4 w-4 shrink-0 rounded border border-white/15" style={{ backgroundColor: token.hex }} /><span className="min-w-0 flex-1 truncate">{token.name}</span><code className="text-[#817d72]">{token.hex}</code><span className="text-[#817d72]">×{token.usage_count}</span></div>)}{!colorTokens.length && <p className="text-[10px] text-[#817d72]">No color tokens were extracted.</p>}</div>
                    </section>
                    <section>
                      <p className="mb-2 text-[10px] uppercase tracking-wider text-[#817d72]">Typography tokens</p>
                      <div className="space-y-1">{typographyTokens.filter((token) => !search || `${token.fontFamily} ${token.fontSize} ${token.fontWeight}`.toLowerCase().includes(search.toLowerCase())).map((token, index) => <div key={`${token.fontFamily}-${token.fontSize}-${index}`} className="rounded px-1 py-1 text-[10px] text-[#c7c2b6]"><span className="block truncate">{token.fontFamily || 'Unknown font'} · {token.fontSize ?? '—'} px</span><span className="text-[#817d72]">Weight {token.fontWeight ?? '—'} · used {token.usage_count}×</span></div>)}{!typographyTokens.length && <p className="text-[10px] text-[#817d72]">No typography tokens were extracted.</p>}</div>
                    </section>
                  </div>
                ) : layerTree.length ? (
                  <div className="space-y-0.5 p-1">{layerTree.filter(layerMatches).map((node) => renderLayerNode(node))}</div>
                ) : (
                  <div className="space-y-3 p-1">
                    {[{ title: 'Pages & frames', items: frames }, { title: 'Components', items: components }].map((group) => (
                      <section key={group.title}>
                        <p className="mb-1 px-2 text-[10px] uppercase tracking-wider text-[#817d72]">{group.title}</p>
                        {group.items.filter((item) => !search || item.name.toLowerCase().includes(search.toLowerCase()) || item.type.toLowerCase().includes(search.toLowerCase())).map((item) => (
                          <button key={item.id} className={`flex min-h-7 w-full items-start gap-2 rounded px-2 py-1.5 text-left ${selectedFrameId === item.id ? 'bg-[#3b4033] text-white' : 'text-[#aaa69b] hover:bg-white/5 hover:text-white'}`} onClick={() => onSelectFrame?.(item.id)} title={`${item.type} · ${item.children_count ?? 0} children`}><span className="mt-0.5 text-[#b4d265]">{item.type.toLowerCase().includes('text') ? 'T' : item.type.toLowerCase().includes('component') ? '◈' : '▧'}</span><span className="min-w-0"><span className="block truncate">{item.name}</span><span className="block text-[10px] text-[#817d72]">{item.type} · {item.children_count ?? 0} children</span></span></button>
                        ))}
                        {!group.items.length && <p className="px-2 py-1 text-[#817d72]">No imported items available.</p>}
                      </section>
                    ))}
                  </div>
                )}
              </div>
            </aside>
          )}
          {showExplorer && <div className="w-1 shrink-0 cursor-col-resize bg-white/5 hover:bg-[#b4d265]" role="separator" aria-label="Resize explorer" onPointerDown={startResize} />}

          <main ref={mainRef} className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            {(view === 'split' || view === 'preview' || view === 'design' || view === 'compare') && (
              <section style={view === 'split' ? { width: `${splitRatio}%` } : view === 'compare' ? { width: '50%' } : undefined} className={`flex min-w-0 flex-col overflow-hidden ${view === 'split' || view === 'compare' ? 'shrink-0 border-r border-white/10' : 'w-full'}`}>
                <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 px-3 text-xs">
                  <span className="text-[#c7c2b6]">{view === 'design' || view === 'compare' ? 'Original Figma design' : 'Live preview'}</span>
                  <button className="rounded p-1 text-[#aaa69b] hover:bg-white/10 hover:text-white" onClick={() => { setOutputTab('output'); setShowConsole((open) => !open) }} title="Show preview output"><Play size={13} /></button>
                </div>
                {view === 'design' || view === 'compare' ? (
                  <div className={`flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#141411] p-4 ${view === 'compare' ? 'border-t border-white/10' : ''}`}>
                    {originalFrameUrl ? <img src={originalFrameUrl} alt={`Original Figma frame ${frames.find((frame) => frame.id === selectedFrameId)?.name ?? ''}`} className="max-h-full max-w-full rounded border border-white/10 object-contain" style={{ zoom: zoom / 100 }} /> : <div className="text-center text-xs text-[#aaa69b]">{selectedFrameId ? <><p className="text-[#d7d3c9]">{frames.find((frame) => frame.id === selectedFrameId)?.name ?? selectedFrameId}</p><p className="mt-2 max-w-xs">Loading the original Figma frame, or the image could not be rendered. Check that the Figma connection is available.</p></> : <p>Select a frame in Figma Layers to inspect its source design.</p>}</div>}
                  </div>
                ) : hasPreviewableProject ? (
                  <Suspense fallback={<div className="grid min-h-0 flex-1 place-items-center text-xs text-[#817d72]">Starting isolated project preview…</div>}><SandpackPanel files={files} viewport={viewport} customWidth={customWidth} customHeight={customHeight} zoom={zoom} showConsole={showConsole && outputTab === 'output'} /></Suspense>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#aaa69b]"><Code2 size={24} className="text-[#7f8b6e]" /><p className="text-sm text-[#d7d3c9]">Preview is ready when a project entry file exists</p><p>Generate or add a React entry file such as src/App.tsx to run the isolated preview.</p></div>
                )}
              </section>
            )}

            {view === 'compare' && <section className="flex min-w-0 flex-col overflow-hidden border-l border-white/10" style={{ width: '50%' }}><div className="flex h-9 shrink-0 items-center justify-between border-b border-white/10 px-3 text-xs"><span className="text-[#c7c2b6]">Generated project preview</span><span className="text-[#817d72]">Sandboxed</span></div>{hasPreviewableProject ? <Suspense fallback={<div className="grid flex-1 place-items-center text-xs text-[#817d72]">Starting isolated preview…</div>}><SandpackPanel files={files} viewport={viewport} customWidth={customWidth} customHeight={customHeight} zoom={zoom} showConsole={showConsole && outputTab === 'output'} /></Suspense> : <div className="grid flex-1 place-items-center p-5 text-center text-xs text-[#aaa69b]">Generate project files to compare the output.</div>}</section>}

            {(view === 'split' || view === 'code') && (
              <>
              {view === 'split' && <div className="w-1 shrink-0 cursor-col-resize bg-white/5 hover:bg-[#b4d265]" role="separator" aria-label="Resize preview and code editor" onPointerDown={startSplitResize} />}
              <section style={view === 'split' ? { width: `${100 - splitRatio}%` } : undefined} className={`flex min-w-0 flex-col overflow-hidden ${view === 'split' ? 'shrink-0' : 'w-full'}`}>
                <div className="flex h-9 shrink-0 items-center gap-1 overflow-x-auto border-b border-white/10 bg-[#201f1b] px-2">
                  {openPaths.map((path) => <button key={path} className={`flex h-8 shrink-0 items-center gap-2 border-b-2 px-2 text-xs ${path === selectedPath ? 'border-[#b4d265] text-white' : 'border-transparent text-[#aaa69b]'}`} onClick={() => setSelectedPath(path)}><span>{path.split('/').pop()}</span><span aria-label="Close file tab" role="button" className="rounded p-0.5 hover:bg-white/10" onClick={(event) => { event.stopPropagation(); setOpenPaths((current) => current.filter((item) => item !== path)); if (path === selectedPath) setSelectedPath(openPaths.find((item) => item !== path) ?? null) }}><X size={12} /></span></button>)}
                  {!openPaths.length && <span className="px-2 text-xs text-[#817d72]">No file selected</span>}
                </div>
                {selected ? (
                  <div className="min-h-0 flex-1">
                    <Suspense fallback={<div className="grid h-full place-items-center text-xs text-[#aaa69b]">Loading Monaco editor…</div>}>
                      <MonacoEditor
                        height="100%"
                        path={selected.path}
                        language={language}
                        value={selected.content}
                        theme="vs-dark"
                        onChange={(value) => updateFile(selected.path, value ?? '')}
                        onValidate={(markers) => setProblemMessages(markers.map((marker) => `${selected.path}:${marker.startLineNumber} ${marker.message}`))}
                        onMount={(editor) => { editorRef.current = editor as typeof editorRef.current }}
                        options={{ automaticLayout: true, readOnly: saving, minimap: { enabled: false }, fontFamily: 'Cascadia Code, Consolas, monospace', fontSize: 13, lineNumbers: 'on', folding: true, bracketPairColorization: { enabled: true }, autoIndent: 'full', formatOnPaste: true, formatOnType: true, scrollBeyondLastLine: false, wordWrap: 'off', tabSize: 2, padding: { top: 10 }, suggestOnTriggerCharacters: true }}
                      />
                    </Suspense>
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-[#aaa69b]"><Code2 size={24} className="text-[#7f8b6e]" /><p className="text-sm text-[#d7d3c9]">No code file selected</p><p>Choose a generated file or use the plus button to create one.</p></div>
                )}
                {selected && <div className="flex h-8 shrink-0 items-center justify-between border-t border-white/10 px-3 text-[10px] text-[#817d72]"><span>{language.toUpperCase()} · {selected.path}</span><span>{selected.content.split('\n').length} lines · {selected.content.length} chars</span><button className="hover:text-white" onClick={() => editorRef.current?.getAction('editor.action.formatDocument')?.run()}>Format file</button></div>}
              </section>
              </>
            )}
          </main>
        </div>

        {showConsole && outputTab === 'problems' && <><div className="h-1 shrink-0 cursor-row-resize bg-white/5 hover:bg-[#b4d265]" role="separator" aria-label="Resize problems panel" onPointerDown={startOutputResize} /><div style={{ height: outputHeight }} className="shrink-0 border-t border-white/10 bg-[#201f1b]"><div className="flex h-8 items-center justify-between border-b border-white/10 px-3 text-xs"><span>Problems {problemMessages.length > 0 && `(${problemMessages.length})`}</span><button className="text-[#aaa69b] hover:text-white" onClick={() => setShowConsole(false)} aria-label="Close output"><X size={14} /></button></div><div className="h-[calc(100%-2rem)] overflow-auto">{problemMessages.length ? <ul className="space-y-1 p-3 text-xs text-[#e3b77c]">{problemMessages.map((message, index) => <li key={`${message}-${index}`}>{message}</li>)}</ul> : <p className="p-3 text-xs text-[#aaa69b]">No editor diagnostics.</p>}</div></div></>}

        {aiProposal && (
          <section className="max-h-48 shrink-0 overflow-auto border-t border-[#7f8b6e] bg-[#24251f] px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#d7d3c9]">AI proposal ready for review</p>
                <p className="text-[11px] text-[#aaa69b]">{changedProposalFiles.length} changed or added, {removedProposalFiles.length} removed. Your working copy has not been replaced.</p>
              </div>
              <div className="flex gap-2">
                <button className={panelButton} onClick={onRejectAI} disabled={saving}>Reject</button>
                <button className={`${panelButton} border-[#77846a] bg-[#b4d265] text-[#171714]`} onClick={onAcceptAI} disabled={saving}>Accept changes</button>
              </div>
            </div>
            <div className="mt-2 max-h-28 overflow-auto font-mono text-[10px]">
              {changedProposalFiles.slice(0, 6).map((file) => {
                const oldFile = files.find((current) => current.path === file.path)
                const diff = lineDiff(oldFile?.content ?? '', file.content)
                return (
                  <div key={file.path} className="mb-2">
                    <div className="mb-0.5 text-[#b4d265]">{file.path}</div>
                    {diff.removed.slice(0, 3).map((line, index) => <div key={`old-${index}`} className="truncate bg-[#7b3530]/20 px-1 text-[#e7a39b]">− {line || ' '}</div>)}
                    {diff.added.slice(0, 3).map((line, index) => <div key={`new-${index}`} className="truncate bg-[#47563b]/25 px-1 text-[#c4d99f]">+ {line || ' '}</div>)}
                  </div>
                )
              })}
              {removedProposalFiles.map((file) => <div key={file.path} className="mb-1 text-[#e7a39b]">− Removed file: {file.path}</div>)}
            </div>
          </section>
        )}

        {showPalette && <div className="absolute inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh]" onMouseDown={(event) => { if (event.target === event.currentTarget) setShowPalette(false) }}><div className="w-full max-w-lg overflow-hidden rounded-lg border border-white/15 bg-[#201f1b] shadow-2xl"><input autoFocus value={paletteQuery} onChange={(event) => setPaletteQuery(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') setShowPalette(false); if (event.key === 'Enter' && commands[0]) { commands[0].action(); setShowPalette(false) } }} className="h-11 w-full border-b border-white/10 bg-transparent px-4 text-sm outline-none placeholder:text-[#817d72]" placeholder="Type a workspace command…" />{commands.length ? <div className="max-h-72 overflow-auto p-1">{commands.map((command) => <button key={command.label} className="block w-full rounded px-3 py-2 text-left text-xs text-[#c7c2b6] hover:bg-white/10 hover:text-white" onClick={() => { command.action(); setShowPalette(false) }}>{command.label}</button>)}</div> : <p className="p-4 text-xs text-[#aaa69b]">No matching commands.</p>}</div></div>}

        {onAskAI && <form className="flex h-11 shrink-0 items-center gap-2 border-t border-white/10 bg-[#201f1b] px-3" onSubmit={(event) => { event.preventDefault(); if (ask.trim()) { onAskAI(ask.trim(), selectedPath ?? undefined, problemMessages); setAsk('') } }}><span className="text-[#b4d265]">✦</span><input value={ask} onChange={(event) => setAsk(event.target.value)} className="min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-[#817d72]" placeholder="Ask Desinify AI to improve this project…" /><button className="rounded-md bg-[#b4d265] px-3 py-1.5 text-xs font-medium text-[#171714] disabled:opacity-40" disabled={!ask.trim()}>Send</button></form>}
    </div>
  )
}
