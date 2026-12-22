import { useState } from 'react'
import { Link } from 'react-router-dom'
import { recordReturnState } from '../returnState.js'
import './Rava.css'

const states = [
  {
    name: 'Hold',
    pressure: 'Contained',
    terrain: 'The ridge keeps its shape. Pressure gathers below it without becoming an instruction.',
    detail: 'Rava remembers the pressure that formed the stone. The terrain resists change.',
    trace: 'Fault held · water waiting'
  },
  {
    name: 'Reshape',
    pressure: 'Articulated',
    terrain: 'The fault becomes a path. A ridge shifts, water turns, and the mountain opens from within.',
    detail: 'Fault-lines articulate. A ridge shifts; water finds a new path; a cave opens from inside the mountain.',
    trace: 'Ridge shifted · water rerouted'
  },
  {
    name: 'Listen',
    pressure: 'Released',
    terrain: 'The force withdraws. Erosion continues carrying the change that Rava no longer needs to hold.',
    detail: 'Rava does not stop erosion. He lets the stone forget him and remembers each phase of its change.',
    trace: 'Pressure released · memory retained'
  }
]

export default function Rava() {
  const [state, setState] = useState(0)
  const current = states[state]

  function choose(index) {
    setState(index)
    recordReturnState('Rava', states[index].name, states[index].detail)
  }

  return <main className={`rava-page rava-state-${state}`}>
    <div className="rava-field" aria-hidden="true">
      <div className="rava-field__halo" />
      <div className="rava-field__strata">
        <i /><i /><i /><i /><i />
      </div>
      <div className="rava-field__water" />
      <div className="rava-field__fault"><i /><i /><i /></div>
      <div className="rava-field__stone"><span>Rava</span></div>
      <p className="rava-field__caption">Pressure becomes terrain</p>
    </div>

    <section className="rava-copy">
      <p className="rava-copy__kicker">The Sixth Guest · Gravemarrow</p>
      <h1>Rava, the Stone-Mover.</h1>
      <p className="rava-copy__introduction">Rava is the force that makes stone remember it can move. Not a builder or sculptor: an earthquake wearing a body.</p>

      <fieldset className="rava-actions">
        <legend>Set the pressure reading</legend>
        {states.map((reading, index) => (
          <button
            aria-pressed={index === state}
            className={index === state ? 'is-active' : ''}
            onClick={() => choose(index)}
            type="button"
            key={reading.name}
          >
            <span>{String(index + 1).padStart(2, '0')}</span>
            {reading.name}
          </button>
        ))}
      </fieldset>

      <aside className="rava-reading" aria-live="polite">
        <div>
          <span>Pressure</span>
          <strong>{current.pressure}</strong>
        </div>
        <p>{current.terrain}</p>
        <small>{current.trace}</small>
      </aside>

      <blockquote>“Weight is not permanence. It’s participation.”</blockquote>

      <nav className="rava-nav" aria-label="Rava passages">
        <Link to="/drift-systems">Follow the drift</Link>
        <Link to="/glyphs/hourglass">Read time under tension</Link>
        <Link to="/">Return to the Portal</Link>
      </nav>
    </section>
  </main>
}
