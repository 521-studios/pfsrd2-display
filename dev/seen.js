import { useEffect, useState } from 'react'
import { createAccess } from '@521studios/access'

const env = /\.staging\./.test(window.location.hostname) ? '.staging' : ''
const access = createAccess({ app: 'rules-reference', authority: `https://auth${env}.521studios.com` })

// 04mpl.7: what this person can see (521-architect admin-app.md section 3): for the header's app
// menu and links to other apps. `user` is the one signed in, null for nobody and undefined until that's known.
export function useSeen(user) {
  const sub = user?.profile?.sub
  const [answer, setAnswer] = useState({})
  useEffect(() => {
    if (user === undefined) return undefined
    let live = true
    access.check({ token: user?.access_token }).then((s) => live && setAnswer({ sub, seen: s }))
    return () => { live = false }
  }, [user, sub])
  return answer.seen && answer.sub === sub ? answer.seen : access.checking // never someone else's
}

// Monster Lab's search: for who can see it. A link to it (?mode=lab) doesn't wait for the answer, or the rules
// search would be drawn first and then taken away.
export const showsLab = (seen, search) => seen.can('monster-lab') || (seen.state === 'checking' && new URLSearchParams(search).get('mode') === 'lab')
