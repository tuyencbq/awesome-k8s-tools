#!/usr/bin/env python3
"""
Interactive addition and subtraction practice for numbers between 0 and 10.

The defaults focus on the user request (operands drawn from 0-10 and only
addition/subtraction), but the script exposes a few knobs so it can scale with
different lesson plans without any additional code changes.
"""

from __future__ import annotations

import argparse
import random
import sys
from dataclasses import dataclass
from typing import Iterable, Sequence

QUIT_WORDS = {"q", "quit", "exit"}


def positive_int(value: str) -> int:
    """argparse helper that only accepts strictly positive integers."""
    try:
        number = int(value)
    except ValueError as exc:
        raise argparse.ArgumentTypeError(f"{value!r} is not an integer") from exc
    if number <= 0:
        raise argparse.ArgumentTypeError("value must be > 0")
    return number


def parse_args(argv: Sequence[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Play a quick math game that drills addition and subtraction using "
            "numbers in the inclusive range [0, 10] by default."
        )
    )
    parser.add_argument(
        "-r",
        "--rounds",
        type=positive_int,
        default=10,
        help="How many questions to ask (default: %(default)s).",
    )
    parser.add_argument(
        "--min-number",
        type=int,
        default=0,
        help="Smallest number that can appear in a question (default: %(default)s).",
    )
    parser.add_argument(
        "--max-number",
        type=int,
        default=10,
        help="Largest number that can appear in a question (default: %(default)s).",
    )
    parser.add_argument(
        "-o",
        "--operations",
        choices=("add", "sub"),
        default=("add", "sub"),
        nargs="+",
        help=(
            "Operations to drill. Supply one or both of %(choices)s "
            "(default: both)."
        ),
    )
    parser.add_argument(
        "--allow-negative",
        action="store_true",
        help=(
            "Allow subtraction problems whose answers are negative. "
            "By default the minuend is always greater than or equal to "
            "the subtrahend so answers stay within the configured range."
        ),
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=None,
        help="Seed for the random generator (set for reproducible sessions).",
    )
    args = parser.parse_args(argv)

    if args.min_number > args.max_number:
        parser.error("--min-number must be <= --max-number")

    # argparse preserves duplicates; trim so we do not over-weight an operation.
    args.operations = tuple(dict.fromkeys(args.operations))  # type: ignore[attr-defined]
    return args


@dataclass
class ScoreBoard:
    correct: int = 0
    incorrect: int = 0

    @property
    def answered(self) -> int:
        return self.correct + self.incorrect

    @property
    def accuracy(self) -> float:
        if self.answered == 0:
            return 0.0
        return (self.correct / self.answered) * 100


def prompt_for_answer(question: str) -> int | None:
    """Prompt user for an integer answer; return None if they want to quit."""
    while True:
        raw = input(question).strip()
        if not raw:
            print("Please enter a number or 'q' to quit.")
            continue
        lowered = raw.lower()
        if lowered in QUIT_WORDS:
            return None
        try:
            return int(raw)
        except ValueError:
            print(f"{raw!r} is not a whole number. Try again or type 'q' to stop.")


def generate_problem(
    rng: random.Random, operations: Iterable[str], min_number: int, max_number: int, allow_negative: bool
) -> tuple[str, int]:
    op = rng.choice(tuple(operations))
    a = rng.randint(min_number, max_number)
    b = rng.randint(min_number, max_number)

    if op == "sub" and not allow_negative and a < b:
        a, b = b, a

    if op == "add":
        question = f"{a} + {b}"
        answer = a + b
    else:
        question = f"{a} - {b}"
        answer = a - b

    return question, answer


def play_game(args: argparse.Namespace) -> None:
    rng = random.Random(args.seed)
    board = ScoreBoard()
    operations = args.operations

    print(
        "Type the answer to each problem (or 'q' to quit early).\n"
        f"Numbers range from {args.min_number} to {args.max_number}."
    )

    for round_number in range(1, args.rounds + 1):
        question, correct_answer = generate_problem(
            rng, operations, args.min_number, args.max_number, args.allow_negative
        )
        user_answer = prompt_for_answer(f"Q{round_number}: {question} = ")
        if user_answer is None:
            print("\nThanks for playing! Ending the session early.")
            break

        if user_answer == correct_answer:
            board.correct += 1
            print("✅ Correct!\n")
        else:
            board.incorrect += 1
            print(f"🚫 Not quite. The right answer was {correct_answer}.\n")

    print("-" * 40)
    print("Session summary")
    print(f" Questions attempted : {board.answered}")
    print(f" Correct answers     : {board.correct}")
    print(f" Incorrect answers   : {board.incorrect}")
    print(f" Accuracy            : {board.accuracy:.1f}%")
    remaining = args.rounds - board.answered
    if remaining > 0:
        print(f" Questions skipped   : {remaining}")


def main(argv: Sequence[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        play_game(args)
    except KeyboardInterrupt:
        print("\nSession interrupted. Great effort today!")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
