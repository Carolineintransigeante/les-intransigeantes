import { useState, useEffect } from 'react'
import { supabase } from './supabase'
import { citations } from './citations'
import './App.css'

export default function App() {
  const [tab, setTab] = useState('citations')
  const [idx, setIdx] = useState(0)
  const [user, setUser] = useState(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState('login')
  const [authMsg, setAuthMsg] = useState('')
  const [favs, setFavs] = useState([])
  const [freqMin, setFreqMin] = useState(180)
  const [notifsOn, setNotifsOn] = useState(false)
  const [notifStatus, setNotifStatus] = useState('Rappels désactivés')
  const [notifTimer, setNotifTimer] = useState(null)
  const [copyLabel, setCopyLabel] = useState('Copier')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUser(data?.session?.user ?? null))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!user) return
    loadFavs()
    loadPrefs()
  }, [user])

  async function loadFavs() {
    const { data } = await supabase.from('favoris').select('citation').eq('user_id', user.id)
    if (data) setFavs(data.map(d => d.citation))
  }

  async function loadPrefs() {
    const { data } = await supabase.from('preferences').select('*').eq('user_id', user.id).single()
    if (data) { setFreqMin(data.freq_minutes); setNotifsOn(data.notifs_actives) }
  }

  async function savePrefs(freq, on) {
    await supabase.from('preferences').upsert({ user_id: user.id, freq_minutes: freq, notifs_actives: on })
  }

  async function handleAuth(e) {
    e.preventDefault()
    setAuthMsg('')
    if (authMode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setAuthMsg(error.message)
    } else {
      const { error } = await supabase.auth.signUp({ email, password })
      if (error) setAuthMsg(error.message)
      else setAuthMsg('Vérifie ta boîte mail pour confirmer ton compte.')
    }
  }

  async function toggleFav() {
    if (!user) { setTab('compte'); return }
    const c = citations[idx]
    if (favs.includes(c)) {
      await supabase.from('favoris').delete().eq('user_id', user.id).eq('citation', c)
      setFavs(f => f.filter(x => x !== c))
    } else {
      await supabase.from('favoris').insert({ user_id: user.id, citation: c })
      setFavs(f => [...f, c])
    }
  }

  async function removeFav(c) {
    await supabase.from('favoris').delete().eq('user_id', user.id).eq('citation', c)
    setFavs(f => f.filter(x => x !== c))
  }

  function next() { setIdx(i => (i + 1) % citations.length) }
  function prev() { setIdx(i => (i - 1 + citations.length) % citations.length) }
  function random() { setIdx(Math.floor(Math.random() * citations.length)) }

  function copy() {
    navigator.clipboard.writeText(`« ${citations[idx]} » — Les Intransigeantes`)
    setCopyLabel('Copié ✓')
    setTimeout(() => setCopyLabel('Copier'), 1800)
  }

  function handleNotifToggle(on) {
    setNotifsOn(on)
    savePrefs(freqMin, on)
    if (on) {
      if (Notification.permission === 'default') Notification.requestPermission()
      startNotifs(freqMin)
    } else {
      clearInterval(notifTimer)
      setNotifStatus('Rappels désactivés')
    }
  }

  function handleFreqChange(f) {
    setFreqMin(f)
    savePrefs(f, notifsOn)
    if (notifsOn) { clearInterval(notifTimer); startNotifs(f) }
  }

  function startNotifs(freq) {
    sendNotif()
    const t = setInterval(sendNotif, freq * 60 * 1000)
    setNotifTimer(t)
    setNotifStatus(`Actif — toutes les ${freq < 60 ? freq + ' min' : freq / 60 + 'h'}`)
  }

  function sendNotif() {
    const c = citations[Math.floor(Math.random() * citations.length)]
    if (Notification.permission === 'granted') new Notification('Les Intransigeantes', { body: c })
    setNotifStatus('Dernier : ' + c.slice(0, 55) + '…')
  }

  const isFav = favs.includes(citations[idx])

  return (
    <div className="app">
      <div className="logo">Les Intransigeantes</div>
      <div className="tab-bar">
        {['citations','favoris','notifs','compte'].map(t => (
          <button key={t} className={`tab${tab===t?' active':''}`} onClick={() => setTab(t)}>
            {t === 'notifs' ? 'Notifications' : t.charAt(0).toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {tab === 'citations' && (
        <div className="panel">
          <div className="counter">{idx + 1} / {citations.length}</div>
          <div className="card">
            <div className="quote-mark">"</div>
            <p className="citation-text">{citations[idx]}</p>
          </div>
          <div className="controls">
            <button className="btn" onClick={prev}>← Préc.</button>
            <button className={`btn btn-fav${isFav?' saved':''}`} onClick={toggleFav}>{isFav ? '♥' : '♡'}</button>
            <button className="btn" onClick={random}>⇄</button>
            <button className="btn" onClick={next}>Suiv. →</button>
            <button className="btn" onClick={copy}>{copyLabel}</button>
          </div>
        </div>
      )}

      {tab === 'favoris' && (
        <div className="panel">
          {favs.length === 0
            ? <p className="empty">Tes citations préférées apparaîtront ici.</p>
            : <div className="favs-list">
                {favs.map((f, i) => (
                  <div key={i} className="fav-item">
                    <p className="fav-text">{f}</p>
                    <button className="fav-del" onClick={() => removeFav(f)}>×</button>
                  </div>
                ))}
              </div>
          }
        </div>
      )}

      {tab === 'notifs' && (
        <div className="panel">
          <div className="notif-panel">
            <div className="notif-row">
              <span className="notif-label">Activer les rappels</span>
              <label className="toggle">
                <input type="checkbox" checked={notifsOn} onChange={e => handleNotifToggle(e.target.checked)} />
                <span className="slider" />
              </label>
            </div>
            <div className="notif-row">
              <span className="notif-label">Fréquence</span>
              <select className="notif-select" value={freqMin} onChange={e => handleFreqChange(Number(e.target.value))}>
                <option value={30}>Toutes les 30 min</option>
                <option value={60}>Toutes les heures</option>
                <option value={120}>Toutes les 2h</option>
                <option value={180}>Toutes les 3h</option>
                <option value={360}>Toutes les 6h</option>
                <option value={480}>Matin + soir</option>
              </select>
            </div>
            <p className={`notif-status${notifsOn?' on':''}`}>{notifStatus}</p>
          </div>
          <p className="notif-hint">Active les notifications navigateur pour recevoir tes rappels même quand l'app est fermée.</p>
        </div>
      )}

      {tab === 'compte' && (
        <div className="panel">
          {user ? (
            <div className="compte-panel">
              <p className="notif-label" style={{color:'#a0968a',marginBottom:'1rem'}}>{user.email}</p>
              <button className="btn" onClick={() => supabase.auth.signOut()}>Se déconnecter</button>
            </div>
          ) : (
            <form className="auth-form" onSubmit={handleAuth}>
              <p className="auth-title">{authMode === 'login' ? 'Connexion' : 'Créer un compte'}</p>
              <input className="auth-input" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
              <input className="auth-input" type="password" placeholder="Mot de passe" value={password} onChange={e => setPassword(e.target.value)} required />
              {authMsg && <p className="auth-msg">{authMsg}</p>}
              <button className="btn btn-full" type="submit">{authMode === 'login' ? 'Se connecter' : "S'inscrire"}</button>
              <button type="button" className="auth-switch" onClick={() => setAuthMode(m => m === 'login' ? 'signup' : 'login')}>
                {authMode === 'login' ? 'Pas encore de compte ? Créer un compte' : 'Déjà un compte ? Se connecter'}
              </button>
            </form>
          )}
        </div>
      )}

      <p className="tagline">Tu sais déjà. Il est temps d'agir.</p>
    </div>
  )
}