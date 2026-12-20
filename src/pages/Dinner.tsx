import { useState } from 'react'
import Roulette from '../components/Roulette'
import DinnerQuiz from '../components/DinnerQuiz'

export default function Dinner() {
  const [mode, setMode] = useState<'roulette' | 'quiz'>('roulette')
  return (
    <main className="page">
      <h1>What's for dinner?</h1>
      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={mode === 'roulette'} className={mode === 'roulette' ? 'on' : ''} onClick={() => setMode('roulette')}>
          🎡 Roulette
        </button>
        <button role="tab" aria-selected={mode === 'quiz'} className={mode === 'quiz' ? 'on' : ''} onClick={() => setMode('quiz')}>
          💬 Help me choose
        </button>
      </div>
      {mode === 'roulette' ? <Roulette /> : <DinnerQuiz />}
    </main>
  )
}
