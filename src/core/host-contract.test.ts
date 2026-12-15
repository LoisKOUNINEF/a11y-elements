import { describe, expect, it } from 'vitest';
import * as host from './host.js';
import { runHostContract } from './host-contract.js';

// The default host (a11y-elements' own sanitizer) passes its own contract.
runHostContract(host, { describe, it, expect });
