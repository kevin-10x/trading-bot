import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { Toaster } from 'sonner'
import './index.css'
import { TRPCProvider } from "@/providers/trpc"
import { WorkspaceProvider } from "@/providers/workspace"
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <TRPCProvider>
        <WorkspaceProvider>
          <App />
          <Toaster position="bottom-right" theme="dark" richColors />
        </WorkspaceProvider>
      </TRPCProvider>
    </BrowserRouter>
  </StrictMode>,
)
