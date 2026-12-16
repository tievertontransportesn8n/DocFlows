// Gera os toques suaves dos lembretes em public/sounds (WAV 16-bit mono). Uso: node scripts/gen-lembrete-sounds.cjs
const fs = require('fs')
const sr = 22050
const TAU = Math.PI * 2
const env = (t, a, d) => Math.min(1, t / a) * Math.exp(-t * d)

function render(name, dur, fn) {
  const n = Math.floor(sr * dur)
  const b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8)
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34)
  b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  const fade = Math.floor(sr * 0.08)
  for (let i = 0; i < n; i++) {
    let v = fn(i / sr)
    if (i > n - fade) v *= (n - i) / fade
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2)
  }
  fs.writeFileSync(`public/sounds/${name}.wav`, b)
}

const note = (t, start, f, a, d, h = 0) => {
  const x = t - start
  if (x < 0) return 0
  return env(x, a, d) * (Math.sin(TAU * f * x) + h * Math.sin(TAU * f * 2 * x) * Math.exp(-x * 5))
}

// Cristal: arpejo agudo e cintilante
render('lembrete-cristal', 2.2, (t) =>
  0.2 * (note(t, 0, 1568, 0.004, 3) + note(t, 0.14, 2093, 0.004, 3) + note(t, 0.28, 2637, 0.004, 2.8)))

// Harpa: notas dedilhadas subindo
render('lembrete-harpa', 2.4, (t) =>
  0.22 * [523.25, 659.25, 783.99, 1046.5].reduce((s, f, i) => s + note(t, i * 0.16, f, 0.003, 2.6, 0.4), 0))

// Gota: gota d'água com eco suave
render('lembrete-gota', 1.8, (t) => {
  const drop = (s) => {
    const x = t - s
    if (x < 0) return 0
    const f = 500 + 500 * Math.exp(-x * 30)
    return env(x, 0.003, 7) * Math.sin(TAU * f * x)
  }
  return 0.3 * (drop(0) + 0.4 * drop(0.28) + 0.15 * drop(0.56))
})

// Marimba: madeira macia, duas notas
render('lembrete-marimba', 1.6, (t) => {
  const m = (s, f) => {
    const x = t - s
    if (x < 0) return 0
    return env(x, 0.002, 7) * (Math.sin(TAU * f * x) + 0.35 * Math.sin(TAU * f * 4 * x) * Math.exp(-x * 25))
  }
  return 0.28 * (m(0, 523.25) + m(0.22, 659.25))
})

// Aurora: acorde em "pad" que cresce e se dissolve
render('lembrete-aurora', 3.0, (t) => {
  const swell = Math.min(1, t / 0.5) * Math.exp(-Math.max(0, t - 0.5) * 1.3)
  return 0.13 * swell * [329.63, 415.3, 493.88, 659.25].reduce((s, f) => s + Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 1.003 * t), 0) / 2
})
console.log('ok')
