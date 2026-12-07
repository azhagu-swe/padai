export function printPadaiBanner(port = 4173) {
  const gold = '\x1b[38;5;214m';
  const white = '\x1b[1;37m';
  const dim = '\x1b[2m';
  const reset = '\x1b[0m';

  console.log(`
  ${gold}╭───╮${reset}   ${white}Pad${gold}AI${reset} ${dim}v1.0.0 — படை (Local-First Agent Squad)${reset}
  ${gold}│ ••│${reset}   ${dim}Workspace UI:${reset}  http://localhost:${port}
  ${gold}╰─•─╯${reset}   ${dim}Mode:${reset}          BYOK (Claude • Gemini • OpenAI • Ollama)
  `);
}
