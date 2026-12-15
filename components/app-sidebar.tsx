'use client';
import Link, { useLinkStatus } from "next/link"
import { usePathname } from "next/navigation"
import {
  Inbox,
  Landmark,
  LayoutDashboard,
  List,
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
import { LogOutButton } from "@/features/auth/LogOutButton"

type Item = {
  title: string
  url: string
  icon: LucideIcon
  /** Fetch the page in full when the owner reaches for the link. */
  fetchAhead: boolean
}

export const items: Item[] = [
  { title: "Overview", url: "/", icon: LayoutDashboard, fetchAhead: true },
  { title: "Budget", url: "/budget", icon: Wallet, fetchAhead: true },
  // The bare /accounts shows the account in the last-account cookie, which
  // changes without a change of address. A page fetched ahead is kept by
  // address, so it could show the account before the last one picked.
  { title: "Accounts", url: "/accounts", icon: Landmark, fetchAhead: false },
  { title: "Transactions", url: "/transactions", icon: List, fetchAhead: true },
  { title: "Review Inbox", url: "/review", icon: Inbox, fetchAhead: true },
  { title: "Import", url: "/import", icon: Upload, fetchAhead: true },
  { title: "Rules", url: "/rules", icon: SlidersHorizontal, fetchAhead: true },
  { title: "Settings", url: "/settings", icon: Settings, fetchAhead: true },
]

/**
 * While a click waits for its page, the icon pulses. It starts after 100 ms,
 * so a page that's already fetched shows no flash. With reduced motion it dims
 * instead.
 */
export const PENDING_ICON =
  "animate-pulse [animation-delay:100ms] motion-reduce:animate-none motion-reduce:opacity-50"

/** The item's icon and title, inside its link, where the link's status is known. */
function ItemContent({ title, icon: Icon }: Pick<Item, "title" | "icon">) {
  const { pending } = useLinkStatus()
  return (
    <>
      <Icon className={pending ? PENDING_ICON : undefined} />
      <span>{title}</span>
    </>
  )
}

export function AppSidebar() {
  const pathname = usePathname()
  const { setOpenMobile } = useSidebar()

  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarTrigger />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Budget Builder</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={pathname === item.url}>
                    {item.fetchAhead ? (
                      <IntentLink href={item.url} onClick={() => setOpenMobile(false)}>
                        <ItemContent title={item.title} icon={item.icon} />
                      </IntentLink>
                    ) : (
                      <Link href={item.url} prefetch={false} onClick={() => setOpenMobile(false)}>
                        <ItemContent title={item.title} icon={item.icon} />
                      </Link>
                    )}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <LogOutButton />
      </SidebarFooter>
    </Sidebar>
  )
}
