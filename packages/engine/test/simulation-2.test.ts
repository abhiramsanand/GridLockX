import { runSimulations } from './simulation-suite';

// Split across files so that vitest runs the shards in parallel.
runSimulations(2000, 40);
