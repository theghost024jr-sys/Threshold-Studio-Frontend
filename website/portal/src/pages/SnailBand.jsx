import { useState } from 'react'
import { Link } from 'react-router-dom'
import beetleArt from '../assets/beetle-percussion.png'
import { recordReturnState } from '../returnState.js'
import './SnailBand.css'

const instruments = [
  ['Snail banjo', 'The Snail gives the clearing a line to follow.', '01', 'ground'],
  ['Beetle rhythm', 'A pulse like distant thunder wakes an old pathway.', '02', 'pulse'],
  ['Moth violins', 'Tiny strings gather the air around the measure.', '03', 'air'],
  ['Frog bass', 'The Frog plays bass; the clearing answers low and slow.', '04', 'answer']
]

export default function SnailBand() {
  const [beat, setBeat] = useState(0)
  const [name, detail, number, register] = instruments[beat]
  function play(index) {
    setBeat(index)
    recordReturnState('Snail Band Clearing', instruments[index][0], `${instruments[index][1]} The traveler syncs to the Old Forest hum.`)
  }

  return <main className="snail-band" data-register={register}>
    <div className="band-canopy" aria-hidden="true" />
    <div className="band-rings" aria-hidden="true"><i /><i /><i /><i /></div>
    <section className="band-copy">
      <p>Old Forest · Snail’s Domain</p>
      <h1>The band is how the forest speaks.</h1>
      <p>The Snail gives orientation on banjo. The Beetle keeps time. A Moth lifts the measure on teeny tiny violins. When the Old Forest sings together, Absence rests instead of collapsing the traveler.</p>
      <div className="band-instruments" aria-label="Clearing instruments">
        {instruments.map(([label, , indexNumber], index) => (
          <button
            className={index === beat ? 'is-active' : ''}
            type="button"
            aria-pressed={index === beat}
            onClick={() => play(index)}
            key={label}
          >
            <span>{indexNumber}</span>
            {label}
          </button>
        ))}
      </div>
      <aside className="band-reading" aria-live="polite">
        <span className="band-reading__index">{number} / 04</span>
        <strong>{name}</strong>
        <p>{detail}</p>
      </aside>
      <div className="band-pulse" aria-hidden="true">
        {instruments.map((instrument, index) => (
          <i
            className={index <= beat ? 'is-heard' : ''}
            key={instrument[0]}
            style={{ '--band-step': index }}
          />
        ))}
      </div>
      <p className="band-note">The Snail plucks from the edge inward. The Beetle plays from the center outward. The Moth’s teeny tiny violins hold the space between them. The band is the Old Forest singing together.</p>
      <p className="band-listening">They listen to each other. The Beetle hears the Frog playing bass; the Frog listens for the groove and brings in the low end. The band is a loop, not a chain.</p>
      <nav aria-label="Snail Band departures">
        <Link to="/motion">Follow an awakened pathway</Link>
        <Link to="/quiet-grove">Enter the Quiet Grove</Link>
        <Link to="/old-forest-trek">Return to the Old Forest Trek</Link>
        <Link to="/">Return to the Portal</Link>
      </nav>
    </section>
    <figure className="band-beetle">
      <div className="band-beetle__pulse" aria-hidden="true" />
      <img src={beetleArt} alt="The Beetle playing percussion in its forest nest" />
      <figcaption>Alignment in motion · {register}</figcaption>
    </figure>
  </main>
}
