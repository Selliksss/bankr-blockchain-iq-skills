# What a seller's history is, and what it is not

One wallet's daily row in Blockchain IQ's Conformance Index, up to 90 days. Source:
<https://www.blockchainiq.co/x402/index#methodology>.

## What each day carries

| Field | Meaning |
| :--- | :--- |
| `day` | The probe day. |
| `rank` | The seller's rank among mainnet sellers that day. |
| `grade` | A, B, C, D or F, from the day's score. |
| `score` | 0 to 100, the mean of the seller's listed resources' scores. |
| `resources` / `probed` | How many resources the seller lists, and how many were probed that day. |
| `valid402Share` | The share of those probes that came back as a valid x402 402. |
| `uptime7d` | The share of the seller's probes over its last seven daily rows that returned a valid 402. |
| `v2` | How many of its resources spoke x402 protocol version 2. |
| `hosts` | How many hosts the seller's resources sit on. |

`summary` adds `daysReturned`, `latest`, `bestScore`, `worstScore` and every `gradeChanges` entry
with the day it happened.

## How to read it

- **A stable grade is the point.** A seller holding the same letter with a narrow score band is
  answering the handshake the same way every day. That is the most a probe can show.
- **Grade changes are usually deployments.** One change, then a return, is a probe landing while
  something was being shipped. Sixteen changes in thirty days is a different claim: the handshake
  is not answered the same way twice.
- **`uptime7d` below 95%** means some of the daily probes did not get a valid 402 back. It is a
  reading about the seller's endpoints, not about the seller's data.
- **A falling rank is relative.** Ranks move when other sellers improve. Read the score, not only
  the position.

## What it cannot tell you

- Whether the data is accurate, current, or worth its price.
- Whether the seller honours what it sells. The probe makes no payment, so the record is entirely
  about the opening move.
- Anything about safety. The publisher declines to make a safety claim and this reference does not
  invent one.

## The last honest test

Pay the cheapest resource the seller offers and read what comes back. A history says how often the
door was answered; it cannot say what is behind it.
