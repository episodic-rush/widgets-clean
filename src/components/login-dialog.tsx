import { NotificationApi } from '@widget-js/core'
import { Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { auth } from '@/api/auth'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

interface LoginDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

/**
 * Username/password login against the app's own auth service.
 */
export function LoginDialog({ open, onOpenChange, onSuccess }: LoginDialogProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!open) {
      setPassword('')
      setLoading(false)
    }
  }, [open])

  const submit = async () => {
    if (!username.trim() || !password) {
      toast.error('请输入账号和密码')
      return
    }

    setLoading(true)
    try {
      const { error } = await auth.signInWithPassword({
        username: username.trim(),
        password,
      })
      if (error) {
        NotificationApi.error(error.message)
        return
      }
      toast.success('登录成功')
      onOpenChange(false)
      onSuccess?.()
    }
    finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>登录</DialogTitle>
          <DialogDescription>
            使用账号密码登录以使用同步和 AI 功能
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            submit()
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="login-username">账号</Label>
            <Input
              id="login-username"
              autoComplete="username"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="邮箱或用户名"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="login-password">密码</Label>
            <Input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="密码"
            />
          </div>
          <Button type="submit" disabled={loading} className="w-full">
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            登录
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
