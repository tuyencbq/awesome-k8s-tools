#!/usr/bin/env node
'use strict';

/**
 * Node.js edition of the addition/subtraction practice game.
 * Defaults keep operands within 0-10, matching the user request, but flags let
 * instructors tune the experience (rounds, range, operations, etc.).
 */

const readline = require('readline');

const QUIT_WORDS = new Set(['q', 'quit', 'exit']);

function positiveInt(value, flagName) {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${flagName} expects an integer > 0 (received ${value})`);
  }
  return parsed;
}

function parseArgs(argv) {
  const config = {
    rounds: 10,
    minNumber: 0,
    maxNumber: 10,
    operations: ['add', 'sub'],
    allowNegative: false,
    seed: undefined,
  };

  const args = argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    const [key, inlineValue] = arg.split('=', 2);

    const nextValue = () => {
      if (inlineValue !== undefined) {
        return inlineValue;
      }
      i += 1;
      if (i >= args.length) {
        throw new Error(`Missing value for ${key}`);
      }
      return args[i];
    };

    switch (key) {
      case '-r':
      case '--rounds':
        config.rounds = positiveInt(nextValue(), key);
        break;
      case '--min-number':
        config.minNumber = Number(nextValue());
        if (!Number.isInteger(config.minNumber)) {
          throw new Error('--min-number expects an integer');
        }
        break;
      case '--max-number':
        config.maxNumber = Number(nextValue());
        if (!Number.isInteger(config.maxNumber)) {
          throw new Error('--max-number expects an integer');
        }
        break;
      case '-o':
      case '--operations': {
        const ops = [];
        while (i + 1 < args.length && !args[i + 1].startsWith('-')) {
          ops.push(args[++i]);
        }
        if (inlineValue !== undefined) {
          ops.push(...inlineValue.split(',').filter(Boolean));
        }
        if (!ops.length) {
          throw new Error(`${key} expects one or more of: add sub`);
        }
        const normalized = ops.map((op) => op.trim().toLowerCase());
        const valid = new Set(['add', 'sub']);
        normalized.forEach((op) => {
          if (!valid.has(op)) {
            throw new Error(`Unsupported operation "${op}". Use add or sub.`);
          }
        });
        config.operations = [...new Set(normalized)];
        break;
      }
      case '--allow-negative':
        config.allowNegative = true;
        break;
      case '--seed': {
        const raw = nextValue();
        const parsedSeed = Number(raw);
        if (!Number.isInteger(parsedSeed)) {
          throw new Error('--seed expects an integer');
        }
        config.seed = parsedSeed;
        break;
      }
      default:
        if (key.startsWith('-')) {
          throw new Error(`Unknown flag: ${key}`);
        }
    }
  }

  if (config.minNumber > config.maxNumber) {
    throw new Error('--min-number must be <= --max-number');
  }

  return config;
}

function createRng(seed) {
  if (seed === undefined) {
    return Math.random;
  }
  let state = seed >>> 0 || 0x9e3779b9;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function generateProblem(rng, operations, minNumber, maxNumber, allowNegative) {
  const op = operations[Math.floor(rng() * operations.length)];
  const a = minNumber + Math.floor(rng() * (maxNumber - minNumber + 1));
  const b = minNumber + Math.floor(rng() * (maxNumber - minNumber + 1));

  let left = a;
  let right = b;
  if (op === 'sub' && !allowNegative && left < right) {
    [left, right] = [right, left];
  }

  if (op === 'add') {
    return {
      question: `${left} + ${right}`,
      answer: left + right,
    };
  }
  return {
    question: `${left} - ${right}`,
    answer: left - right,
  };
}

async function promptForAnswer(rl, question) {
  const ask = (prompt) => new Promise((resolve) => rl.question(prompt, resolve));
  // eslint-disable-next-line no-constant-condition
  while (true) {
    const raw = (await ask(question)).trim();
    if (!raw) {
      console.log("Please enter a number or 'q' to quit.");
      continue;
    }
    const lower = raw.toLowerCase();
    if (QUIT_WORDS.has(lower)) {
      return null;
    }
    const value = Number(raw);
    if (Number.isInteger(value)) {
      return value;
    }
    console.log(`"${raw}" is not a whole number. Try again or type 'q' to stop.`);
  }
}

async function playGame(config) {
  const rng = createRng(config.seed);
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  let correct = 0;
  let incorrect = 0;

  console.log(
    "Type the answer to each problem (or 'q' to quit early).\n" +
      `Numbers range from ${config.minNumber} to ${config.maxNumber}.`
  );

  try {
    for (let round = 1; round <= config.rounds; round += 1) {
      const { question, answer } = generateProblem(
        rng,
        config.operations,
        config.minNumber,
        config.maxNumber,
        config.allowNegative
      );
      const userAnswer = await promptForAnswer(rl, `Q${round}: ${question} = `);
      if (userAnswer === null) {
        console.log('\nThanks for playing! Ending the session early.');
        break;
      }
      if (userAnswer === answer) {
        correct += 1;
        console.log('✅ Correct!\n');
      } else {
        incorrect += 1;
        console.log(`🚫 Not quite. The right answer was ${answer}.\n`);
      }
    }
  } finally {
    rl.close();
  }

  const answered = correct + incorrect;
  const accuracy = answered === 0 ? 0 : (correct / answered) * 100;
  const skipped = config.rounds - answered;

  console.log('----------------------------------------');
  console.log('Session summary');
  console.log(` Questions attempted : ${answered}`);
  console.log(` Correct answers     : ${correct}`);
  console.log(` Incorrect answers   : ${incorrect}`);
  console.log(` Accuracy            : ${accuracy.toFixed(1)}%`);
  if (skipped > 0) {
    console.log(` Questions skipped   : ${skipped}`);
  }
}

async function main() {
  try {
    const config = parseArgs(process.argv);
    await playGame(config);
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exitCode = 1;
  }
}

main();
