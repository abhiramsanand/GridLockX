import { simulateMatch, type SimPolicy } from '../src/index';

// Usage: npm run simulate -- [matches per policy] [first seed]
const count = Number(process.argv[2] ?? 200);
const first = Number(process.argv[3] ?? 1);
let failed = false;
for (const policy of ['BOTS', 'CHAOS'] as SimPolicy[]) {
  const wins = { BLUE: 0, ORANGE: 0 };
  let turns = 0;
  let longest = 0;
  for (let seed = first; seed < first + count; seed++) {
    const { state, problems } = simulateMatch(seed, policy);
    if (problems.length > 0) {
      failed = true;
      console.error(problems.join('\n'));
    }
    if (state.winner) wins[state.winner]++;
    turns += state.version;
    longest = Math.max(longest, state.version);
  }
  console.log(`${policy}: ${count} matches, Blue ${wins.BLUE} / Orange ${wins.ORANGE}, average ${(turns / count).toFixed(1)} turns, longest ${longest}`);
}
process.exit(failed ? 1 : 0);
