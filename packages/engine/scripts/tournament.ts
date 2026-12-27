import { applyAction, BOT_TUNING, chooseBotAction, createMatch, createRng, teamOf, type TeamId } from '../src/index';

// Usage: tsx tournament.ts [matches] [SHARP stock value] [SHARP depth] [CASUAL stock value]. SHARP plays CASUAL, swapping sides every match.
const count = Number(process.argv[2] ?? 60);
if (process.argv[3]) BOT_TUNING.SHARP.stock = Number(process.argv[3]);
if (process.argv[4]) BOT_TUNING.SHARP.depth = Number(process.argv[4]);
if (process.argv[5]) BOT_TUNING.CASUAL.stock = Number(process.argv[5]);
let sharpWins = 0;
let blueWins = 0;
let turns = 0;
const placed = { SHARP: 0, CASUAL: 0 };
const started = Date.now();
for (let seed = 0; seed < count; seed++) {
  const sharp: TeamId = seed % 2 === 0 ? 'BLUE' : 'ORANGE';
  const rng = createRng(seed + 1);
  let s = createMatch('t');
  while (s.status === 'ACTIVE' && s.version < 1500) {
    const a = chooseBotAction(s, teamOf(s.currentPlayer) === sharp ? 'SHARP' : 'CASUAL', rng, `a${s.version}`);
    const r = a && applyAction(s, a);
    if (!r?.ok) throw new Error('bot produced no legal action');
    s = r.state;
  }
  if (s.winner === sharp) sharpWins++;
  if (s.winner === 'BLUE') blueWins++;
  turns += s.version;
  for (const b of s.blocks) placed[b.team === sharp ? 'SHARP' : 'CASUAL']++;
}
const { stock, depth } = BOT_TUNING.SHARP;
console.log(
  `SHARP depth ${depth} stock ${stock}: won ${sharpWins}/${count}, Blue won ${blueWins}/${count}, ${(turns / count).toFixed(0)} turns, ` +
  `blocks a match SHARP ${(placed.SHARP / count).toFixed(1)} CASUAL ${(placed.CASUAL / count).toFixed(1)}, ${((Date.now() - started) / turns).toFixed(1)} ms a turn`,
);
