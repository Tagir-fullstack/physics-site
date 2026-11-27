import type { ReactNode } from 'react'
import { Navigate, useLocation, useMatch } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import LabLoading from './LabLoading'

export default function ProRouteGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const adminRoute = useMatch('/admin/*')
  const teacherRoute = useMatch('/teacher/*')
  const { user, isLoading, isPremium } = useAuth()
  if (!adminRoute && !teacherRoute) return children
  if (isLoading) return <LabLoading/>
  if (!user) return <Navigate to={'/sign-in?redirect=' + encodeURIComponent(pathname)} replace/>
  if (!isPremium) return <Navigate to="/premium" replace/>
  // The endpoint still verifies admin/teacher scope and resource ownership per request.
  return children
}
