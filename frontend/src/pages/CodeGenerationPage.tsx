import React, { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useScroll, useSpring, AnimatePresence } from 'framer-motion'
import { CodePreview } from '../components/codegen/CodePreview'
import { CodeGenerationToolbar } from '../components/codegen/CodeGenerationToolbar'
import {
  generateCode,
  getGenerationHistory,
  regenerateCode,
  downloadGenerationZip,
  downloadGenerationTar,
  saveBlobAsFile,
  createGenerationStream,
} from '../api/codeGeneration'
import type { FileOutput, GenerationVersion, StreamEvent } from '../api/codeGeneration'
import PageTransition from '../components/ui/PageTransition'
import AILoadingState from '../components/ui/AILoadingState'
import { Button } from '../components/ui/Button'

export default function CodeGenerationPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const navigate = useNavigate()

  const [files, setFiles] = useState<FileOutput[]>([])
  const [versions, setVersions] = useState<GenerationVersion[]>([])
  const [currentVersionId, setCurrentVersionId] = useState<string | undefined>()
  const [isGenerating, setIsGenerating] = useState(false)
  const [isOptimizing, setIsOptimizing] = useState(false)
  const [isExporting, setIsExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('ai-prompt')
  const [searchParams] = useSearchParams()
  const selectedFrameId = searchParams.get('frame_id')

  // Streaming & Terminal state
  const [streamingLogs, setStreamingLogs] = useState<string[]>([])
  const [streamingProgress, setStreamingProgress] = useState<{ step: number; message: string; percentage: number } | null>(null)
  const [isStreaming, setIsStreaming] = useState(false)
  const [showTerminal, setShowTerminal] = useState(false)
  const abortControllerRef = useRef<AbortController | null>(null)
  const logEndRef = useRef<HTMLDivElement>(null)

  // Scroll driven progress
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll({ container: scrollContainerRef })
  const scaleX = useSpring(scrollYProgress, { stiffness: 120, damping: 20 })

  const loadVersions = useCallback(async () => {
    if (!projectId) return
    try {
      const result = await getGenerationHistory(projectId)
      setVersions(result.versions || [])
      if (result.versions && result.versions.length > 0) {
        const latest = result.versions[0]
        setCurrentVersionId(latest.id)
        setFiles(latest.files || [])
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load generation history')
    }
  }, [projectId])

  useEffect(() => {
    if (projectId) {
      setIsLoading(true)
      loadVersions().finally(() => setIsLoading(false))
    } else {
      setIsLoading(false)
    }
  }, [projectId, loadVersions])

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [streamingLogs])

  useEffect(() => () => abortControllerRef.current?.abort(), [])

  const handleGenerate = useCallback(async () => {
    if (!projectId) {
      setError('Open code generation from an imported Figma project to generate code.')
      return
    }
    setIsGenerating(true)
    setError(null)
    setIsStreaming(true)
    setShowTerminal(true)
    setStreamingLogs(['Analyzing the imported Figma design…'])
    setStreamingProgress({ step: 1, message: 'Extracting Figma vector tree...', percentage: 25 })

    try {
      // 1. First attempt: Streamed Code Generation
      const controller = createGenerationStream(
        {
          project_id: projectId,
          frame_ids: selectedFrameId ? [selectedFrameId] : [],
          framework: 'react',
          typescript: true,
          tailwind: true,
          optimization_level: 'standard',
        },
        (event: StreamEvent) => {
          if (event.type === 'log' && typeof event.data === 'string') {
            setStreamingLogs((prev) => [...prev, event.data as string])
          }
          if (event.type === 'progress') {
            setStreamingProgress(event.data)
          }
          if (event.type === 'file_generated' && event.data) {
            setFiles((prev) => {
              const incoming = event.data as FileOutput
              const existingIdx = prev.findIndex((f) => f.path === incoming.path)
              if (existingIdx !== -1) {
                const next = [...prev]
                next[existingIdx] = incoming
                return next
              }
              return [...prev, incoming]
            })
          }
          if (event.type === 'complete' && event.data) {
            const data = event.data as any
            if (data.files && Array.isArray(data.files) && data.files.length > 0) {
              setFiles(data.files)
            }
          }
          if (event.type === 'error') {
            // Gracefully handle without breaking UI
            const errStr = typeof event.data === 'object' ? event.data?.message : event.data
            setStreamingLogs((prev) => [...prev, `[Stream Warning] ${errStr || 'Fallback to verified AST engine...'}`])
            // Fallback to standard generation endpoint
            generateCode({
              project_id: projectId,
              frame_ids: selectedFrameId ? [selectedFrameId] : [],
              framework: 'react',
              typescript: true,
              tailwind: true,
              optimization_level: 'standard',
            }).then((res) => {
              if (res.files && res.files.length > 0) {
                setFiles(res.files)
                setCurrentVersionId(res.generation_id)
                loadVersions()
              }
            }).catch((fallbackError: any) => {
              setError(fallbackError?.message || 'Code generation failed. Please try again.')
            })
          }
          if (event.type === 'done' || event.done) {
            setIsStreaming(false)
            loadVersions().finally(() => setIsGenerating(false))
          }
        }
      )
      abortControllerRef.current = controller
    } catch (e: any) {
      setError(e?.message || 'Failed to generate code')
      setIsStreaming(false)
      setIsGenerating(false)
    }
  }, [projectId, selectedFrameId, loadVersions])

  const handlePromptRefine = useCallback(async (promptText: string) => {
    if (!projectId || !currentVersionId) {
      setError('Generate a project version before applying a refinement.')
      return
    }
    setIsOptimizing(true)
    setError(null)
    setShowTerminal(true)
    setStreamingLogs((prev) => [...prev, `[AI Refine] Applying custom prompt: "${promptText}"`])
    try {
      const result = await regenerateCode({
        generation_id: currentVersionId,
        improvement_type: 'custom',
        framework: 'react',
        prompt: promptText,
      })
      setFiles(result.files || [])
      setCurrentVersionId(result.generation_id)
      setStreamingLogs((prev) => [...prev, '[AI Refine] Applied your instruction to the project files.'])
      await loadVersions()
    } catch (e: any) {
      setError(e?.message || 'Failed to apply prompt refinement')
    } finally {
      setIsOptimizing(false)
    }
  }, [projectId, currentVersionId, loadVersions])

  const handleOptimize = useCallback(async (type: string) => {
    if (!projectId || !currentVersionId) return
    setIsOptimizing(true)
    setError(null)
    setShowTerminal(true)
    setStreamingLogs((prev) => [...prev, `[Optimize] Running optimization: ${type}`])
    try {
      const result = await regenerateCode({
        generation_id: currentVersionId,
        improvement_type: type as any,
        framework: 'react',
      })
      setFiles(result.files || [])
      setCurrentVersionId(result.generation_id)
      await loadVersions()
    } catch (e: any) {
      setError(e?.message || 'Failed to optimize code')
    } finally {
      setIsOptimizing(false)
    }
  }, [projectId, currentVersionId, loadVersions])

  const handleExport = useCallback(async (format: 'zip' | 'tar') => {
    if (!currentVersionId) return
    setIsExporting(true)
    try {
      const archive = format === 'zip'
        ? await downloadGenerationZip(currentVersionId)
        : await downloadGenerationTar(currentVersionId)
      saveBlobAsFile(
        archive,
        `designify-project-${currentVersionId.slice(0, 8)}.${format === 'zip' ? 'zip' : 'tar.gz'}`,
      )
    } catch (e: any) {
      setError(e?.message || 'Failed to export code')
    } finally {
      setIsExporting(false)
    }
  }, [currentVersionId])

  if (isLoading) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center bg-[#070912]">
        <div className="w-full max-w-md">
          <AILoadingState lines={4} />
        </div>
      </div>
    )
  }

  return (
    <PageTransition>
      <div className="flex flex-col h-[calc(100vh-4rem)] bg-[#070912] text-slate-200 overflow-hidden relative">
        {/* Scroll-Driven Top Ambient Indicator */}
        <motion.div
          style={{ scaleX, transformOrigin: '0%' }}
          className="h-[2px] bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 z-50 fixed top-16 left-0 right-0 shadow-[0_0_10px_rgba(34,211,238,0.5)]"
        />

        {/* Cockpit Command Header */}
        <div className="flex flex-wrap items-center justify-between px-4 py-2.5 border-b border-white/10 bg-[#090c16]/95 z-20 gap-3 backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/dashboard')}
              className="flex items-center gap-1.5 text-xs font-mono text-slate-400 hover:text-white transition-colors"
            >
              <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
              </svg>
              <span>Dashboard</span>
            </button>
            <span className="text-white/20">/</span>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
              <h1 className="text-xs font-mono font-bold text-white tracking-wider uppercase">
                AI Studio
              </h1>
            </div>

            {selectedFrameId && (
              <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-[10px] font-mono text-cyan-300">
                Frame: {selectedFrameId}
              </span>
            )}

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-slate-400">
              <span className="text-indigo-400 font-semibold">Gemini 2.5 Flash</span>
              <span>•</span>
              <span className="text-cyan-300">React 18 + TS</span>
              <span>•</span>
              <span className="text-emerald-400">Tailwind 3.4</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowTerminal(!showTerminal)}
              className={`px-2.5 py-1 text-xs font-mono rounded-lg border transition-all flex items-center gap-1.5 ${
                showTerminal 
                  ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shadow-[0_0_12px_rgba(6,182,212,0.2)]' 
                  : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              <span>💻</span>
              <span>Console {streamingLogs.length > 0 && `(${streamingLogs.length})`}</span>
            </button>

            <Button
              onClick={handleGenerate}
              disabled={isGenerating}
              size="sm"
              variant="gradient"
              className="shadow-[0_0_20px_rgba(99,102,241,0.35)]"
            >
              {isGenerating ? (
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Synthesizing...
                </span>
              ) : (
                '⚡ Synthesize Code'
              )}
            </Button>
          </div>
        </div>

        {/* Global Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="px-4 py-2 bg-rose-500/10 border-b border-rose-500/20 flex items-center justify-between text-xs text-rose-300 backdrop-blur-md"
            >
              <div className="flex items-center gap-2">
                <span>⚠️</span>
                <span>{error}</span>
              </div>
              <button onClick={() => setError(null)} className="text-rose-400 hover:text-white px-1.5 py-0.5 rounded">✕</button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Collapsible Neural Terminal Console */}
        <AnimatePresence>
          {showTerminal && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="px-4 py-2.5 bg-[#05060b] border-b border-cyan-500/30 max-h-36 overflow-y-auto font-mono text-xs text-slate-300 space-y-1 z-10"
            >
              <div className="flex items-center justify-between border-b border-white/5 pb-1 mb-1.5 text-[10px] text-slate-500">
                <span className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  Neural Compilation Telemetry
                </span>
                {streamingProgress && (
                  <span className="text-cyan-400 font-semibold">{streamingProgress.percentage}% - {streamingProgress.message}</span>
                )}
              </div>
              {streamingLogs.map((log, i) => (
                <div key={i} className="truncate flex items-start gap-1">
                  <span className="text-cyan-400 font-bold">&gt;</span>
                  <span className="text-slate-300 leading-relaxed">{log}</span>
                </div>
              ))}
              <div ref={logEndRef} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Workspace Stage */}
        <div ref={scrollContainerRef} className="flex flex-1 overflow-hidden relative">
          <CodeGenerationToolbar
            versions={versions}
            currentVersionId={currentVersionId}
            onSelectVersion={(v) => {
              setCurrentVersionId(v.id)
              setFiles(v.files || [])
            }}
            onRestoreVersion={(v) => {
              setCurrentVersionId(v.id)
              setFiles(v.files || [])
            }}
            onOptimize={handleOptimize}
            onPromptRefine={handlePromptRefine}
            onExport={handleExport}
            onDownloadZip={() => { void handleExport('zip') }}
            onRegenerate={handleGenerate}
            isGenerating={isGenerating}
            isOptimizing={isOptimizing}
            isExporting={isExporting}
            activeTab={activeTab}
            onTabChange={setActiveTab}
            disabled={isGenerating}
          />

          <div className="flex-1 flex flex-col overflow-hidden">
            {files.length > 0 ? (
              <CodePreview
                files={files}
                onRefresh={handleGenerate}
                refreshing={isGenerating}
              />
            ) : (
              <div className="flex-1 overflow-y-auto p-8 flex flex-col items-center justify-center text-center">
                <div className="max-w-md">
                  <p className="text-xs uppercase tracking-[.16em] text-muted-foreground">Code workspace</p>
                  <h2 className="mt-3 font-display text-2xl font-semibold text-foreground">No code generated yet</h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    Generate React files from this imported Figma project. Your generated files and versions will appear here.
                  </p>
                  <Button onClick={handleGenerate} disabled={isGenerating} className="mt-6">
                    {isGenerating ? 'Generating…' : 'Generate from this project'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  )
}
