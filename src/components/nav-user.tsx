import type { LucideIcon } from 'lucide-react'
import {
  ChevronsUpDown,

} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { LoginDialog } from '@/components/login-dialog'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import UserAvatar from '@/components/user-avatar'

export function NavUser({
  user,
}: {
  user: {
    name: string
    email: string
    avatar?: string
    icon?: LucideIcon
  }
}) {
  const navigate = useNavigate()
  const [loginOpen, setLoginOpen] = useState(false)

  const handleClick = () => {
    if (user.email) {
      navigate('/user/profile')
    }
    else {
      setLoginOpen(true)
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          size="lg"
          className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
          onClick={handleClick}
        >
          <UserAvatar
            src={user.avatar}
            alt={user.name}
            className="h-8 w-8 rounded-lg bg-sidebar-primary text-sidebar-primary-foreground"
          />
          <div className="grid flex-1 text-left text-sm leading-tight">
            <span className="truncate font-medium">{user.name}</span>
          </div>
          <ChevronsUpDown className="ml-auto size-4" />
        </SidebarMenuButton>
      </SidebarMenuItem>
      <LoginDialog
        open={loginOpen}
        onOpenChange={setLoginOpen}
        onSuccess={() => navigate('/user/profile')}
      />
    </SidebarMenu>
  )
}
