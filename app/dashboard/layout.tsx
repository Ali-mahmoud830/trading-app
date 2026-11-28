import type React from "react"
import BottomNavigation from "@/components/bottom-navigation"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen bg-slate-950">
      <main>{children}</main>
      <BottomNavigation />
    </div>
  )
}
