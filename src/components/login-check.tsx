import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { LoginDialog } from '@/components/login-dialog'
import { useUser } from '@/hooks/use-user'

interface LoginCheckProps {
  children: React.ReactNode
}

export function LoginCheck({ children }: LoginCheckProps) {
  const { user, loading: userLoading, refreshUser } = useUser()
  const [loginOpen, setLoginOpen] = useState(false)

  if (!user && !userLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh]">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Lock className="h-6 w-6" />
            </EmptyMedia>
            <EmptyTitle>需要登录</EmptyTitle>
            <EmptyDescription>
              请先登录账号以继续使用
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={() => setLoginOpen(true)}>
              立即登录
            </Button>
          </EmptyContent>
        </Empty>
        <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} onSuccess={refreshUser} />
      </div>
    )
  }

  return <>{children}</>
}
