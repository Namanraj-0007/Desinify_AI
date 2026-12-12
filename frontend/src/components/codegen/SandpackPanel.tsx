import {
  SandpackConsole,
  SandpackPreview,
  SandpackProvider,
} from '@codesandbox/sandpack-react'
import type { FileEntry } from './componentSynthesizer'

interface Props {
  files: FileEntry[]
  viewport: 'desktop' | 'tablet' | 'mobile' | 'custom'
  customWidth: number
  customHeight: number
  zoom: number
  showConsole: boolean
}

const toSandpackFiles = (files: FileEntry[]) => Object.fromEntries(files.map((file) => [
  file.path.startsWith('/') ? file.path : `/${file.path}`,
  { code: file.content },
]))

export default function SandpackPanel({ files, viewport, customWidth, customHeight, zoom, showConsole }: Props) {
  const sandboxFiles = toSandpackFiles(files)
  const isReactProject = files.some((file) => /\.(tsx?|jsx?)$/.test(file.path))
  const hasMain = ['/src/main.tsx', '/src/main.jsx'].some((path) => Object.prototype.hasOwnProperty.call(sandboxFiles, path))
  const hasIndex = ['/src/index.tsx', '/src/index.jsx'].some((path) => Object.prototype.hasOwnProperty.call(sandboxFiles, path))
  if (isReactProject && !hasIndex && hasMain) {
    sandboxFiles['/src/index.tsx'] = { code: "import './main';" }
  } else if (isReactProject && !hasIndex) {
    const appPath = ['/src/App.tsx', '/src/App.jsx', '/src/App.js', '/src/App.ts']
      .find((path) => Object.prototype.hasOwnProperty.call(sandboxFiles, path))
    if (appPath) {
      const cssFile = ['/src/index.css', '/src/styles.css', '/src/App.css']
        .find((path) => Object.prototype.hasOwnProperty.call(sandboxFiles, path))
      const cssImport = cssFile ? `import './${cssFile.split('/').pop()}';` : ''
      sandboxFiles['/src/index.tsx'] = {
        code: `import React from 'react'; import { createRoot } from 'react-dom/client'; import App from './${appPath.split('/').pop()?.replace(/\.(tsx?|jsx?)$/, '')}'; ${cssImport} createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);`,
      }
    }
  }
  const template = isReactProject ? (files.some((file) => /\.tsx?$/.test(file.path)) ? 'react-ts' : 'react') : 'static'

  return (
    <SandpackProvider
      template={template}
      files={sandboxFiles}
      options={{ autorun: true, recompileMode: 'delayed', recompileDelay: 450, externalResources: [] }}
      theme="dark"
    >
      <div className="flex h-full min-h-0 flex-col overflow-hidden bg-[#f7f7f5]">
        <div className="min-h-0 flex-1 overflow-auto bg-white">
          <div className="mx-auto overflow-hidden shadow-xl transition-[width]" style={{ width: viewport === 'desktop' ? '100%' : viewport === 'tablet' ? '768px' : viewport === 'mobile' ? '390px' : `${customWidth}px`, height: viewport === 'custom' ? `${customHeight}px` : '100%', minHeight: viewport === 'custom' ? undefined : '100%', maxWidth: '100%', maxHeight: viewport === 'custom' ? 'none' : '100%', zoom: zoom / 100 }}>
            <SandpackPreview style={{ height: '100%' }} showOpenInCodeSandbox={false} showRefreshButton showNavigator={false} />
          </div>
        </div>
        {showConsole && <div className="h-32 shrink-0 overflow-auto border-t border-[#d9d7ce] bg-[#201f1b]"><SandpackConsole /></div>}
      </div>
    </SandpackProvider>
  )
}
