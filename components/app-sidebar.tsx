'use client';
import type { ReactNode } from "react"
import { useLinkStatus } from "next/link"
import { usePathname } from "next/navigation"
import {
  Inbox,
  Landmark,
  LayoutDashboard,
  List,
  Plane,
  Repeat,
  Settings,
  SlidersHorizontal,
  Upload,
  Wallet,
  type LucideIcon,
} from "lucide-react"
import { IntentLink } from "@/components/intent-link"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar"
import { ACCOUNTS_PATH, useAccountsHref } from "@/features/accounts/rememberedAccount"

export type SidebarItem = {
  title: string
  url: string
  icon: LucideIcon
}

/** Each is fetched in full when the owner reaches for its link. */
export const items: readonly SidebarItem[] = [
  { title: "Overview", url: "/", icon: LayoutDashboard },
  { title: "Budget", url: "/budget", icon: Wallet },
  { title: "Trips", url: "/trips", icon: Plane },
  { title: "Accounts", url: ACCOUNTS_PATH, icon: Landmark },
  { title: "Recurring", url: "/recurring", icon: Repeat },
  { title: "Transactions", url: "/transactions", icon: List },
  { title: "Review Inbox", url: "/review", icon: Inbox },
  { title: "Import", url: "/import", icon: Upload },
  { title: "Rules", url: "/rules", icon: SlidersHorizontal },
  { title: "Settings", url: "/settings", icon: Settings },
]

/**
 * While a click waits for its page, the icon pulses. It starts after 100 ms,
 * so a page that's already fetched shows no flash. With reduced motion it dims
 * instead.
 */
export const PENDING_ICON =
  "animate-pulse [animation-delay:100ms] motion-reduce:animate-none motion-reduce:opacity-50"

/** The item's icon and title, inside its link, where the link's status is known. */
function ItemContent({ title, icon: Icon }: Pick<SidebarItem, "title" | "icon">) {
  const { pending } = useLinkStatus()
  return (
    <>
      <Icon className={pending ? PENDING_ICON : undefined} />
      <span>{title}</span>
    </>
  )
}

/** A page under a screen, such as one trip, marks that screen. */
function isCurrent(pathname: string, url: string): boolean {
  return pathname === url || pathname.startsWith(`${url}/`)
}

/** The app shows every screen. The demo names the ones it has. */
export function AppSidebar({
  screens = items,
  footer = null,
  className,
}: {
  screens?: readonly SidebarItem[]
  footer?: ReactNode
  className?: string
}) {
  const pathname = usePathname()
  const { isMobile, setOpenMobile, state } = useSidebar()
  // Folded, the sidebar shows icons alone. A phone's menu always shows the names.
  const folded = state === "collapsed" && !isMobile
  // Accounts' link names the account shown last, so a page kept by address is
  // that account, never the one before (the bare address follows a cookie).
  const accountsHref = useAccountsHref()

  return (
    <Sidebar collapsible="icon" variant="inset" className={className}>
      <SidebarHeader>
        <SidebarTrigger />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Budget Builder</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {screens.map((item) => {
                const href = item.url === ACCOUNTS_PATH ? accountsHref : item.url
                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton asChild isActive={isCurrent(pathname, item.url)}>
                      {/* Keyed by address, so a new account waits for a new hover
                          before it's fetched, rather than as soon as it's picked. */}
                      <IntentLink
                        key={href}
                        href={href}
                        title={folded ? item.title : undefined}
                        onClick={() => setOpenMobile(false)}>
                        <ItemContent title={item.title} icon={item.icon} />
                      </IntentLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      {footer !== null && <SidebarFooter>{footer}</SidebarFooter>}
    </Sidebar>
  )
}
