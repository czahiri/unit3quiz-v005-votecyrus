import './App.css'
import { VoterRegistration } from './components/VoterRegistration'

function App() {
  const githubUrl =
    (import.meta.env.VITE_PUBLIC_GITHUB_URL as string | undefined) ??
    'https://github.com/<your-username>/unit3quiz-v005-votecyrus'

  const statement =
    'As your elected leader, I will treat the overdose crisis like the emergency it is: expand evidence-based treatment, fund harm-reduction and recovery services, and aggressively target fentanyl trafficking—while protecting families with smart prevention and mental-health support. The goal is simple: fewer funerals, more second chances.'

  return (
    <div className="page">
      <header className="hero">
        <div className="heroInner">
          <div className="pill">unit3quiz-v005-votecyrus</div>
          <h1 className="h1">The Overdose Crisis: Data, Accountability, Action</h1>
          <p className="lead">
            This dashboard visualizes U.S. overdose death rates by drug type and lets you segment the trend.
            I’m asking for your support to pass a serious plan that saves lives.
          </p>
        </div>
      </header>

      <main className="container">
        <section className="card">
          <div className="sectionHeader">
            <h2 className="h2">Data visualization</h2>
            <div className="muted">Next commit adds the interactive chart + segmentation UI (drug type, population, year range).</div>
          </div>
          <div className="muted small">
            (This commit exists to demonstrate <b>working Firebase authentication</b> as a discrete milestone.)
          </div>
        </section>

        <VoterRegistration statement={statement} />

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
        </footer>
      </main>
    </div>
  )
}

export default App
