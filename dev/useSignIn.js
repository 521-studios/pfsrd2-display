import { useEffect, useState } from 'react'

// Optional sign-in (h1hn.20.5) for the page. `user` is undefined until the stored one is read, then a user or null.
// `shown` is who the header shows: also undefined while auth-service is asked about someone signed in at another app,
// for 5 seconds at most. `notice` is what went wrong with a press on Sign in or Sign out. `failed`: they came back from
// the login without a sign-in (`cameBackWithout`), and nothing since has signed them in. True only once Sign in shows.
export function useSignIn(auth, cameBackWithout = false) {
  const [user, setUser] = useState(undefined)
  const [asking, setAsking] = useState(false)
  const [notice, setNotice] = useState(null)
  const [failed, setFailed] = useState(cameBackWithout)
  useEffect(() => { if (user) setFailed(false) }, [user])
  useEffect(() => {
    let timer
    const stop = auth.onUserChange(setUser)
    const known = (u) => {
      setUser(u)
      if (u) return
      const answered = () => setAsking(false)
      setAsking(true)
      timer = setTimeout(answered, 5000)
      auth.quietSignIn().then(answered)
    }
    auth.getUser().then(known, (e) => {
      console.warn('sign-in not read:', e.message)
      known(null)
    })
    return () => { clearTimeout(timer); stop() }
  }, [auth])
  const press = (act, words) => () => {
    setNotice(null)
    setFailed(false)
    return act().catch((e) => {
      console.warn(words, e.message)
      setNotice(words)
    })
  }
  const shown = user || (asking ? undefined : user)
  return {
    user,
    shown,
    notice,
    failed: failed && shown === null,
    signIn: press(auth.signIn, 'The sign-in service can’t be reached. Try again in a minute.'),
    signOut: press(auth.signOut, 'Signed out here, but not of other 521 apps: the sign-in service didn’t answer.'),
  }
}
