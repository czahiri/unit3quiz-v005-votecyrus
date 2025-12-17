import './App.css'
import { useEffect, useMemo, useState } from 'react'
import { LineChart } from './components/LineChart'
import { VoterRegistration } from './components/VoterRegistration'
import { useAuthUser } from './hooks/useAuthUser'
import { useWarehouseRetailData } from './hooks/useWarehouseRetailData'
import type { Metric } from './utils/warehouseRetail'
import { ALL_DRUG_TYPES_KEY, metricLabel, metricValue } from './utils/warehouseRetail'
import { auth } from './lib/firebase'
import { signOut } from 'firebase/auth'
import { upsertUserProfile } from './lib/users'

type Theme = 'light' | 'dark'

function App() {
  const data = useWarehouseRetailData()
  const authState = useAuthUser()

  const [itemType, setItemType] = useState<string>(ALL_DRUG_TYPES_KEY)
  const [metric, setMetric] = useState<Metric>('retailSales')
  const [toast, setToast] = useState<string | null>(null)
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('theme')
    if (saved === 'light' || saved === 'dark') return saved
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })

  const githubUrl =
    (import.meta.env.VITE_PUBLIC_GITHUB_URL as string | undefined) ??
    'https://github.com/<your-username>/unit3quiz-v005-votecyrus'

  const statement =
    'I’m Cyrus, and I’m running on transparency and accountability. This data shows how much product moves through warehouse and retail channels each month. As your elected leader, I will modernize oversight, crack down on fraud/diversion, and reinvest revenue into prevention and community safety — while protecting responsible small businesses. If you support this plan, register to vote and help me pass it.'

  const dataset = data.status === 'success' ? data.dataset : null

  const monthRange = useMemo(() => {
    if (!dataset || dataset.monthKeys.length === 0) return { start: '', end: '' }
    return { start: dataset.monthKeys[0], end: dataset.monthKeys[dataset.monthKeys.length - 1] }
  }, [dataset])

  const dataDownloadUrl = '/data/warehouse_retail_sales.csv'

  const itemTypeLabel = useMemo(() => {
    if (itemType === ALL_DRUG_TYPES_KEY) return 'All drug types'
    return itemType
  }, [itemType])

  const points = useMemo(() => {
    if (!dataset) return []
    const byMonth = dataset.totalsByItemType.get(itemType)
    if (!byMonth) return []
    return dataset.monthKeys
      .map((mk) => byMonth.get(mk))
      .filter((t): t is NonNullable<typeof t> => Boolean(t))
      .map((t) => ({
        xLabel: t.month === 1 ? String(t.year) : '',
        tooltipLabel: `${t.year}-${String(t.month).padStart(2, '0')}`,
        y: metricValue(t, metric),
      }))
  }, [dataset, itemType, metric])

  const topItemTypes = useMemo(() => {
    if (!dataset) return []
    const lastMonth = dataset.monthKeys[dataset.monthKeys.length - 1]
    const rows = dataset.itemTypes
      .filter((it) => it !== ALL_DRUG_TYPES_KEY)
      .map((it) => {
        const v = dataset.totalsByItemType.get(it)?.get(lastMonth)
        const val = v ? metricValue(v, metric) : null
        return { itemType: it, value: val }
      })
      .filter((r) => r.value != null)
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
    const max = rows[0]?.value ?? 1
    return rows.slice(0, 8).map((r) => ({ ...r, pct: ((r.value ?? 0) / max) * 100 }))
  }, [dataset, metric])

  // Persist user profiles in Firestore when signed in.
  useEffect(() => {
    if (authState.status !== 'signed_in') return
    upsertUserProfile(authState.user).catch(() => {
      // non-fatal
    })
  }, [authState])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('theme', theme)
  }, [theme])

  // Toast when vote is submitted.
  useEffect(() => {
    function onVoteSubmitted(e: Event) {
      const ev = e as CustomEvent<{ candidate?: string }>
      const who = ev.detail?.candidate ?? 'Cyrus'
      setToast(`Vote submitted for ${who}. Thank you!`)
      window.setTimeout(() => setToast(null), 3200)
    }
    window.addEventListener('voteSubmitted', onVoteSubmitted)
    return () => window.removeEventListener('voteSubmitted', onVoteSubmitted)
  }, [])

  async function doSignOut() {
    if (!auth) return
    await signOut(auth)
  }

  function openVoteModal() {
    window.dispatchEvent(new Event('openVoteModal'))
  }

  return (
    <div className="page">
      <div className="topBar">
        <div className="topBarInner">
          <div className="topBarBrand">Cyrus Campaign</div>
          <div className="authWidget">
            <button
              className="btn btnSoft btnSm"
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label="Toggle light/dark mode"
              title="Toggle light/dark mode"
            >
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            {authState.status === 'signed_in' ? (
              <>
                <div className="authPill" title={authState.user.email ?? undefined}>
                  Signed in{authState.user.email ? `: ${authState.user.email}` : ''}
                </div>
                <button className="btn btnSoft btnSm" type="button" onClick={doSignOut}>
                  Sign out
                </button>
              </>
            ) : (
              <>
                <div className="authPill">Not signed in</div>
                <button className="btn btnPrimary btnSm" type="button" onClick={openVoteModal}>
                  Sign in / Vote
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {toast ? <div className="toast" role="status" aria-live="polite">{toast}</div> : null}

      <header className="hero">
        <div className="heroInner">
          <div className="pill">unit3quiz-v005 — Warehouse & Retail Sales</div>
          <h1 className="h1">Cyrus for Accountability: Track Monthly Sales, Vote for Reform</h1>
          <p className="lead">
            This dashboard graphs monthly warehouse and retail sales activity and lets you segment by product category.
            I’m asking for your support to pass a plan that modernizes oversight while keeping small businesses strong.
          </p>
        </div>
      </header>

      <main className="container">
        <section className="grid">
          <section className="card">
            <div className="sectionHeader">
              <h2 className="h2">Segment the data</h2>
              <div className="muted">
                Choose a drug type (BEER/WINE/LIQUOR/etc.) and metric; the chart shows totals per month across all suppliers.
              </div>
            </div>

            {data.status === 'loading' || data.status === 'idle' ? (
              <div className="muted">Loading and aggregating the dataset (this can take a moment)…</div>
            ) : null}

            {data.status === 'error' ? <div className="error">Error: {data.error}</div> : null}

            {dataset ? (
              <div className="controls">
                <label className="field">
                  <span className="label">Drug type</span>
                  <select value={itemType} onChange={(e) => setItemType(e.target.value)}>
                    {dataset.itemTypes.map((t) => (
                      <option key={t} value={t}>
                        {t === ALL_DRUG_TYPES_KEY ? 'All drug types' : t}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span className="label">Metric</span>
                  <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
                    <option value="retailSales">Retail Sales</option>
                    <option value="retailTransfers">Retail Transfers</option>
                    <option value="warehouseSales">Warehouse Sales</option>
                    <option value="totalAll">Total (all)</option>
                  </select>
                </label>

                <div className="muted small">
                  Coverage: {monthRange.start} → {monthRange.end} · Rows used: {dataset.rowCount.toLocaleString()} ·{' '}
                  <a href={dataDownloadUrl} download>
                    Download CSV
                  </a>
                </div>
              </div>
            ) : null}

            {topItemTypes.length > 0 ? (
              <div className="overview">
                <div className="eyebrow">Latest month snapshot ({monthRange.end})</div>
                <div className="muted small">Top item types by {metricLabel(metric)}</div>
                <div className="barList" role="list">
                  {topItemTypes.map((r) => (
                    <button
                      type="button"
                      className="barRow barButton"
                      role="listitem"
                      key={r.itemType}
                      onClick={() => setItemType(r.itemType)}
                    >
                      <div className="barMeta">
                        <div className="barLabel">{r.itemType}</div>
                        <div className="barVal">{(r.value ?? 0).toFixed(2)}</div>
                      </div>
                      <div className="barTrack" aria-hidden="true">
                        <div className="barFill" style={{ width: `${r.pct}%` }} />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          <LineChart
            points={points}
            title={`Drug Sales (Alcohol): ${itemTypeLabel} — ${metricLabel(metric)}`}
            subtitle="Monthly totals across all suppliers (reported sales/transfers/warehouse movement)"
          />
        </section>

        <VoterRegistration statement={statement} candidate="Cyrus" autoPopup />

        <footer className="footer">
          <div className="footerGrid">
            <div>
              <div className="eyebrow">Assignment citation</div>
              <div className="muted">
                Data URL to cite (per assignment):{' '}
                <a href="https://catalog.data.gov/dataset/warehouse-and-retail-sales" target="_blank" rel="noreferrer">
                  https://catalog.data.gov/dataset/warehouse-and-retail-sales
                </a>
              </div>
            </div>
            <div>
              <div className="eyebrow">GitHub</div>
              <div className="muted">
                <a href={githubUrl} target="_blank" rel="noreferrer">
                  {githubUrl}
                </a>
              </div>
            </div>
          </div>

          <div className="footerIntent">
            <div className="eyebrow">Statement of Intent (at the bottom)</div>
            <div className="muted">{statement}</div>
          </div>
        </footer>
      </main>
    </div>
  )
}

export default App
