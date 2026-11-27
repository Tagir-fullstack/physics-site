import { createContext } from 'react'

// A client-selected restriction; the server derives all actual entitlements itself.
export const AccessPreviewContext = createContext<'basic' | 'lite' | null>(null)
