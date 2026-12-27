import { runSimulations } from './simulation-suite';

// Split across files so that vitest runs the shards in parallel.
runSimulations(1000, 40);
