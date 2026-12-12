import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpRight, Check, ChevronRight, Circle, Eye, EyeOff, FileCode2, FolderKanban, Layers3, Palette, Plus, Search, Trash2 } from 'lucide-react'
import { API } from '../services/api'
import {
  connectFigmaToken,
  importFigmaByUrl,
  listFigmaProjects,
  deleteFigmaProject,
  getFigmaConnected,
  extractFigmaFileKey,
  FigmaProjectSummary,
  FigmaImportResponse,
  FigmaConnectedStatus,
} from '../api/figma'
import { FigmaParserPanels } from '../components/figma/FigmaParserPanels'
import { FigmaProjectCard } from '../components/figma/FigmaProjectCard'
import PageTransition from '../components/ui/PageTransition'
import AILoadingState from '../components/ui/AILoadingState'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import '../styles/dashboard.css'

type Project = { id: string; name: string; created_at: string }

export default function DashboardPage() {
  const navigate = useNavigate()
  const [projects, setProjects] = useState<Project[]>([])
  const [figmaProjects, setFigmaProjects] = useState<FigmaProjectSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [figmaProjectsLoading, setFigmaProjectsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [search, setSearch] = useState('')
  const [figmaToken, setFigmaToken] = useState('')
  const [showToken, setShowToken] = useState(false)
  const [figmaUrl, setFigmaUrl] = useState('')
  const [figmaBusy, setFigmaBusy] = useState(false)
  const [figmaStep, setFigmaStep] = useState<string | null>(null)
  const [figmaResult, setFigmaResult] = useState<FigmaImportResponse | null>(null)
  const [figmaStatus, setFigmaStatus] = useState<FigmaConnectedStatus>({ connected: false })
  const [showTokenInput, setShowTokenInput] = useState(false)
  const createRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const detectedFileKey = extractFigmaFileKey(figmaUrl)
  const totalComponents = figmaProjects.reduce((sum, project) => sum + (project.stats?.total_components ?? 0), 0)
  const totalColors = figmaProjects.reduce((sum, project) => sum + (project.stats?.total_colors ?? 0), 0)
  const visibleProjects = useMemo(() => projects.filter((project) => project.name.toLowerCase().includes(search.trim().toLowerCase())), [projects, search])

  const refresh = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const response = await API.get('/projects')
      setProjects(response.data.projects ?? [])
    } catch (e: any) {
      if (e?.message?.includes('login again') || e?.message?.includes('expired') || e?.message?.includes('Invalid JWT')) {
        navigate('/auth')
        return
      }
      setError(e?.message ?? 'Could not fetch projects.')
    } finally { setLoading(false) }
  }, [navigate])

  const refreshFigmaProjects = useCallback(async () => {
    setFigmaProjectsLoading(true)
    try {
      const result = await listFigmaProjects()
      setFigmaProjects(result.projects ?? [])
    } catch { /* Figma may not be connected yet. */ }
    finally { setFigmaProjectsLoading(false) }
  }, [])

  const checkFigmaConnection = useCallback(async () => {
    try {
      const status = await getFigmaConnected()
      setFigmaStatus(status)
      setShowTokenInput(!status.connected)
    } catch {
      setFigmaStatus({ connected: false })
      setShowTokenInput(true)
    }
  }, [])

  useEffect(() => {
    void refresh()
    void refreshFigmaProjects()
    void checkFigmaConnection()
    const storedUrl = sessionStorage.getItem('figmaUrl')
    if (storedUrl) {
      setFigmaUrl(storedUrl)
      sessionStorage.removeItem('figmaUrl')
    }
  }, [refresh, refreshFigmaProjects, checkFigmaConnection])

  async function createProject() {
    if (!newName.trim() || creating) return
    setCreating(true)
    setError(null)
    try {
      await API.post('/projects', { name: newName.trim() })
      setNewName('')
      await refresh()
    } catch (e: any) { setError(e?.message ?? 'Could not create project.') }
    finally { setCreating(false) }
  }

  async function deleteProject(id: string) {
    setError(null)
    try {
      await API.delete(`/projects/${id}`)
      setProjects((current) => current.filter((project) => project.id !== id))
    } catch (e: any) { setError(e?.message ?? 'Could not delete project.') }
  }

  async function saveFigmaToken() {
    if (!figmaToken.trim() || figmaBusy) return
    setFigmaBusy(true)
    setFigmaStep('Verifying token…')
    setError(null)
    try {
      const result = await connectFigmaToken(figmaToken.trim())
      setFigmaStatus({ connected: true, user: result.user })
      setFigmaToken('')
      setShowToken(false)
      setShowTokenInput(false)
      setFigmaStep('Connected')
    } catch (e: any) {
      setError(e?.message ?? 'Could not connect this Figma token.')
      setFigmaStep(null)
    } finally {
      setFigmaBusy(false)
      window.setTimeout(() => setFigmaStep(null), 1600)
    }
  }

  async function importFigma() {
    if (!figmaUrl.trim() || !detectedFileKey || figmaBusy) return
    setFigmaBusy(true)
    setFigmaStep('Reading design file…')
    setFigmaResult(null)
    setError(null)
    try {
      const result = await importFigmaByUrl({
        figma_url: figmaUrl.trim(),
        project_name: 'Figma Import',
        access_token: figmaToken.trim() || undefined,
      })
      setFigmaResult(result)
      setFigmaStep('Import complete')
      setFigmaStatus((status) => ({ ...status, connected: true }))
      setShowTokenInput(false)
      await refreshFigmaProjects()
    } catch (e: any) {
      setError(e?.message ?? 'Import failed. Check the file link and access token.')
      setFigmaStep(null)
    } finally {
      setFigmaBusy(false)
      window.setTimeout(() => setFigmaStep(null), 1800)
    }
  }

  const scrollToCreate = () => {
    document.getElementById('studio-projects')?.scrollIntoView({ behavior: 'smooth' })
    window.setTimeout(() => createRef.current?.focus(), 180)
  }
  const scrollToImport = () => {
    document.getElementById('studio-figma')?.scrollIntoView({ behavior: 'smooth' })
    window.setTimeout(() => importRef.current?.focus(), 180)
  }

  return (
    <PageTransition>
      <section className="studio-dashboard">
        <header className="studio-header">
          <div className="studio-breadcrumb"><span>WORKSPACE</span><ChevronRight size={13}/><b>OVERVIEW</b></div>
          <div className="studio-header-actions">
            <span className={`studio-connection ${figmaStatus.connected ? 'is-connected' : ''}`}><i/>{figmaStatus.connected ? 'Figma connected' : 'Figma not connected'}</span>
            <button className="studio-create-top" onClick={scrollToCreate}><Plus size={15}/> New project</button>
          </div>
        </header>

        {error && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="studio-error" role="alert"><span><b>Something needs attention</b><small>{error}</small></span><button onClick={() => setError(null)} aria-label="Dismiss error">×</button></motion.div>}

        <section className="studio-welcome">
          <div className="studio-welcome-copy">
            <div className="studio-overline"><span/>YOUR DESIGN WORKSPACE</div>
            <h1>Make the details<br/>feel <em>considered.</em></h1>
            <p>A quieter place to move from a considered design system to components your team can build with.</p>
            <div className="studio-welcome-actions"><button className="studio-button-primary" onClick={scrollToImport}>Import a Figma file <ArrowRight size={15}/></button><button className="studio-button-link" onClick={scrollToCreate}>Start a project <ArrowUpRight size={14}/></button></div>
            <div className="studio-welcome-foot"><span><Circle size={7} fill="currentColor"/> PRIVATE WORKSPACE</span><span>DESINIFY / STUDIO</span></div>
          </div>
          <div className="studio-stage" role="img" aria-label="A dimensional design board with an interface layout, color swatches, and a code handoff card" onPointerMove={(event) => { const bounds = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty('--tilt-x', `${((event.clientY - bounds.top) / bounds.height - .5) * -2.4}deg`); event.currentTarget.style.setProperty('--tilt-y', `${((event.clientX - bounds.left) / bounds.width - .5) * 2.8}deg`) }} onPointerLeave={(event) => { event.currentTarget.style.setProperty('--tilt-x', '0deg'); event.currentTarget.style.setProperty('--tilt-y', '0deg') }}>
            <div className="studio-stage-grid"/><div className="studio-stage-light"/>
            <div className="stage-board">
              <div className="stage-board-bar"><img className="stage-brand-mark" src="/desinify-logo-animated.gif" alt="Desinify"/><span>FIELD NOTES / WEB</span><span className="stage-bar-status"><i/>WORKING FILE</span></div>
              <div className="stage-board-canvas"><div className="stage-canvas-label">01 — HOMEPAGE / DESKTOP</div><div className="stage-artwork"><div className="stage-art-copy"><small>MADE TO LAST</small><b>Objects<br/>with a point<br/><i>of view.</i></b><span>DISCOVER THE COLLECTION <ArrowRight size={10}/></span></div><div className="stage-art-product"><div className="stage-sun"/><div className="stage-vase"><i/><b/></div><div className="stage-plinth"/></div><span className="stage-art-index">FIG. 01</span></div><div className="stage-token-row"><span><i className="swatch-clay"/> CLAY / 06</span><span><i className="swatch-olive"/> MOSS / 04</span><span><i className="swatch-paper"/> BONE / 01</span><span className="stage-dimension">1440 × 960</span></div></div>
              <div className="stage-board-rail"><span>⌘</span><span>◫</span><span>◈</span><span>⌖</span><span>＋</span></div>
            </div>
            <div className="stage-inspector"><div className="stage-inspector-head"><span>COMPONENT</span><span>···</span></div><div className="stage-inspector-preview"><span/><i/><b/></div><div className="stage-inspector-title">Product card <small>Auto layout · 24px</small></div><div className="stage-inspector-rule"/><div className="stage-inspector-line"><span>Radius</span><b>12 px</b></div><div className="stage-inspector-line"><span>Surface</span><i className="swatch-clay"/><b>#C98568</b></div><div className="stage-inspector-footer"><span/> READY FOR HANDOFF <ArrowUpRight size={11}/></div></div>
            <div className="stage-floating-tag"><Layers3 size={12}/> DESIGN SYSTEM <span>02 / 04</span></div>
            <div className="stage-depth-mark">FIG. 01 <i/></div>
          </div>
        </section>

        <section className="studio-stat-strip" aria-label="Workspace overview">
          <div className="studio-stat-intro"><span>AT A GLANCE</span><small>Live workspace data</small></div>
          <div className="studio-stat"><span className="studio-stat-icon"><FolderKanban size={16}/></span><span><b>{projects.length}</b><small>Projects</small></span><i>01</i></div>
          <div className="studio-stat"><span className="studio-stat-icon"><FileCode2 size={16}/></span><span><b>{figmaProjects.length}</b><small>Figma files</small></span><i>02</i></div>
          <div className="studio-stat"><span className="studio-stat-icon"><Layers3 size={16}/></span><span><b>{totalComponents}</b><small>Components</small></span><i>03</i></div>
          <div className="studio-stat"><span className="studio-stat-icon"><Palette size={16}/></span><span><b>{totalColors}</b><small>Color styles</small></span><i>04</i></div>
        </section>

        <section className="studio-import-section" id="studio-figma">
          <div className="studio-section-heading"><div><div className="studio-overline"><span/>FROM FIGMA TO YOUR WORKSPACE</div><h2>Bring the system in.</h2><p>Connect once, then import any file you have access to.</p></div><div className={`studio-figma-state ${figmaStatus.connected ? 'connected' : ''}`}><span/>{figmaStatus.connected ? 'Connected' : 'Setup required'}</div></div>
          <div className="studio-import-cards">
            <article className="studio-import-card"><div className="studio-card-index">A <span>CONNECTION</span></div><h3>Connect your Figma account</h3><p>Use a personal access token to read your files and extract frames, styles, and components.</p>
              {figmaStatus.connected && !showTokenInput ? <div className="studio-connected-account"><span className="studio-connected-check"><Check size={15}/></span><span><b>{figmaStatus.user?.handle ? `@${figmaStatus.user.handle}` : 'Personal token active'}</b><small>Figma access verified</small></span><button onClick={() => setShowTokenInput(true)}>Update token</button></div> : <div className="studio-token-fields"><label htmlFor="studio-token">PERSONAL ACCESS TOKEN</label><div className="studio-input-shell"><Input id="studio-token" type={showToken ? 'text' : 'password'} autoComplete="off" value={figmaToken} onChange={(event) => setFigmaToken(event.target.value)} placeholder="figd_••••••••••••••"/><button type="button" onClick={() => setShowToken((value) => !value)} aria-label={showToken ? 'Hide token' : 'Show token'}>{showToken ? <EyeOff size={15}/> : <Eye size={15}/>}</button></div><div className="studio-token-actions"><Button size="sm" disabled={!figmaToken.trim() || figmaBusy} onClick={() => void saveFigmaToken()}>{figmaBusy && figmaStep ? figmaStep : 'Save token'} <ArrowRight size={13}/></Button><a href="https://www.figma.com/settings" target="_blank" rel="noreferrer">Get a token <ArrowUpRight size={12}/></a>{figmaStatus.connected && <button className="studio-cancel" onClick={() => setShowTokenInput(false)}>Cancel</button>}</div></div>}
              <div className="studio-privacy-note"><span/> Token is stored with your account and never shown here again.</div>
            </article>
            <article className="studio-import-card"><div className="studio-card-index">B <span>FILE SOURCE</span></div><h3>Choose a design file</h3><p>Paste a Figma URL or file key. Your original file stays untouched.</p><label htmlFor="studio-figma-url">FIGMA FILE LINK OR KEY</label><div className="studio-input-shell"><Input id="studio-figma-url" ref={importRef} value={figmaUrl} onChange={(event) => setFigmaUrl(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void importFigma()} placeholder="figma.com/design/…"/><FileCode2 size={16}/></div>{figmaUrl.trim() && <div className={`studio-key-hint ${detectedFileKey ? 'valid' : ''}`}>{detectedFileKey ? <><Check size={12}/> File key recognized <span>{detectedFileKey.slice(0, 10)}…</span></> : 'Use a standard Figma link or file key.'}</div>}<div className="studio-file-actions"><Button size="sm" disabled={!detectedFileKey || figmaBusy} onClick={() => void importFigma()}>{figmaBusy && figmaStep ? figmaStep : 'Import design'} <ArrowRight size={13}/></Button><span>{figmaStatus.connected ? 'Account connected' : 'A token is needed for private files'}</span></div></article>
          </div>
          {figmaBusy && <div className="studio-progress"><span/><span/><span/><span/><span/><small>{figmaStep || 'Working…'}</small></div>}
          {figmaResult && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="studio-result"><div className="studio-result-heading"><span><Check size={16}/></span><div><b>File imported</b><small>{figmaResult.stats?.total_frames || 0} frames · {figmaResult.stats?.total_components || 0} components · {figmaResult.colors.length} colors · {figmaResult.typography.length} type styles</small></div><div className="flex flex-wrap gap-2"><button onClick={() => navigate(`/dashboard/figma/${figmaResult.project_id}`)}>Inspect frames <ArrowRight size={13}/></button><button onClick={() => navigate(`/dashboard/figma/${figmaResult.project_id}/codegen?generate=1`)}>Generate code <ArrowRight size={13}/></button></div></div><FigmaParserPanels pages={figmaResult.pages} frames={figmaResult.frames} components={figmaResult.components} images={figmaResult.images} colors={figmaResult.colors} typography={figmaResult.typography} stats={figmaResult.stats} onSelectFrame={() => navigate(`/dashboard/figma/${figmaResult.project_id}`)}/></motion.div>}
        </section>

        <section className="studio-project-section" id="studio-projects">
          <div className="studio-section-heading studio-project-heading"><div><div className="studio-overline"><span/>IN PROGRESS</div><h2>Your projects <sup>{projects.length.toString().padStart(2, '0')}</sup></h2><p>A small view of everything you are shaping.</p></div><div className="studio-project-tools"><label className="studio-search"><Search size={15}/><input aria-label="Search projects" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a project"/><kbd>/</kbd></label><button className="studio-create-secondary" onClick={scrollToCreate}><Plus size={14}/> New project</button></div></div>
          <div className="studio-create-row"><span><Plus size={16}/></span><Input ref={createRef} value={newName} onChange={(event) => setNewName(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && void createProject()} placeholder="Name your next project…" aria-label="New project name"/><button disabled={!newName.trim() || creating} onClick={() => void createProject()}>{creating ? 'Creating…' : 'Create project'} <ArrowRight size={14}/></button></div>
          {loading ? <div className="studio-loading"><AILoadingState lines={3}/></div> : visibleProjects.length ? <div className="studio-project-grid">{visibleProjects.map((project, index) => <article className="studio-project-card" key={project.id}><div className="studio-project-card-top"><span className={`studio-project-tile tile-${index % 4}`}>{project.name.slice(0, 1).toUpperCase()}</span><button aria-label={`Delete ${project.name}`} onClick={() => void deleteProject(project.id)}><Trash2 size={15}/></button></div><h3>{project.name}</h3><div className="studio-project-date">CREATED {new Date(project.created_at).toLocaleDateString()}</div><div className="studio-project-card-foot"><span><i/> DESIGN PROJECT</span><ArrowUpRight size={14}/></div></article>)}</div> : <div className="studio-empty"><div className="studio-empty-art"><span/><span/><b>+</b></div><div className="studio-overline"><span/>ROOM TO MAKE</div><h3>{search ? 'No projects found.' : 'Start with a blank canvas.'}</h3><p>{search ? 'Try another name or clear your search.' : 'Create a project or import a Figma file to bring your first design into the studio.'}</p><div><button className="studio-button-primary" onClick={scrollToCreate}><Plus size={14}/> Create project</button><button className="studio-button-link" onClick={scrollToImport}>Import a file <ArrowRight size={14}/></button></div></div>}
        </section>

        <section className="studio-library-section"><div className="studio-section-heading"><div><div className="studio-overline"><span/>RECENTLY IMPORTED</div><h2>Figma files</h2><p>Open an import to inspect frames, or generate code from the whole file.</p></div><button className="studio-button-link" onClick={scrollToImport}>Import a file <ArrowRight size={14}/></button></div>{figmaProjectsLoading ? <div className="studio-loading"><AILoadingState lines={2}/></div> : figmaProjects.length > 0 ? <div className="studio-figma-grid">{figmaProjects.map((project) => <FigmaProjectCard key={project.id} project={project} onClick={() => navigate(`/dashboard/figma/${project.id}`)} onGenerate={() => navigate(`/dashboard/figma/${project.id}/codegen?generate=1`)} onDelete={async () => { try { await deleteFigmaProject(project.id); await refreshFigmaProjects() } catch (e: any) { setError(e?.message ?? 'Could not delete imported file.') } }}/>)}</div> : <div className="studio-library-empty"><span><FileCode2 size={17}/></span><div><b>No imported files yet</b><small>Connect Figma and import a source file to see it here.</small></div><button onClick={scrollToImport}>Connect Figma <ArrowRight size={13}/></button></div>}</section>
        <footer className="studio-dashboard-footer"><span>DESINIFY <i>AI</i> / DESIGN WORKSPACE</span><span>DESIGNED TO MOVE WITH YOUR PROCESS</span><span>01 — 04</span></footer>
      </section>
    </PageTransition>
  )
}
