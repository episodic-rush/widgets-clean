import type { RealtimeMessage } from '@/lib/realtime'
import consola from 'consola'
import { useEffect, useRef } from 'react'
import { realtime } from '@/lib/realtime'

/**
 * Subscribe to a realtime channel and receive `event` messages.
 * Passing an empty `channelName` skips the subscription entirely.
 */
export function useRealtimeChannel(
  channelName: string,
  event: string,
  onCallback: (message: RealtimeMessage) => void,
) {
  // Keep the callback in a ref so changing it does not re-subscribe.
  const onCallbackRef = useRef(onCallback)

  useEffect(() => {
    onCallbackRef.current = onCallback
  }, [onCallback])

  useEffect(() => {
    if (!channelName) { return }

    const unsubscribe = realtime.subscribe(
      channelName,
      (message) => {
        if (message.event !== event) { return }
        onCallbackRef.current?.(message)
      },
      status => consola.log('Realtime channel subscription status:', channelName, status),
    )

    return unsubscribe
  }, [channelName, event])
}
