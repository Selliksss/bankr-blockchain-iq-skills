# What the conformance grade is made of

Blockchain IQ's own methodology, as the roster returns it, with the one sentence that matters most
kept where it belongs: **"The grade says how a listed endpoint answered the x402 handshake on the
probe day, not how good the seller is."**

Methodology version v1, score out of 100. Source: <https://www.blockchainiq.co/x402/index#methodology>.

## The score, component by component

| Component | Points | What it means |
| :--- | ---: | :--- |
| `returns-402` | 30 | The resource returns a valid x402 402: HTTP 402 with payment requirements that parse. **Anything else scores 0 and the grade is F.** |
| `valid-accepts` | 20 | The first (primary) `accepts` entry has a valid scheme, network, asset and `payTo`. |
| `x402-v2` | 15 | The 402 speaks x402 protocol version 2. |
| `schema` | 15 | The 402 carries a Bazaar extension, or a v1 `outputSchema`, describing its input or output. |
| `matches-listing` | 10 | The listing's primary offer appears among the 402's `accepts`, with the same network, asset and `payTo`. |
| `price` | 10 | The price can be parsed. |

## Bands

A resource's grade, and a seller's grade from its mean score, use the same bands: **A from 90, B
from 75, C from 60, D from 40, otherwise F.**

An x402 v1 resource earns none of the 15 points for version 2, so it tops out at 85: grade B.

## A seller

A seller is one `payTo` wallet on one network. Its score is the **mean** of its listed resources'
scores, and its letter grade follows from that score.

Sellers are ranked by score, highest first. Ties are broken by unique payers in the last 30 days,
then by calls in the last 30 days.

- **Payer count** is the largest unique-payer count of any one of the seller's endpoints, per
  Bazaar. Payer counts of different endpoints overlap, so they are not added.
- **Call count** is the sum of the seller's endpoints' 30-day calls, per Bazaar.
- **`uptime7d`** is the share of the seller's probes over its last seven daily probe rows that
  returned a valid x402 402.

## The probe

One unpaid request, once a day, to every listed resource of a seller or, for a seller with more
than 500 listed resources, to a sample of 500: its most-called endpoints plus a rotating selection
of the rest. The others are listed but not individually probed that day. **The probe makes no
payment.**

## What this cannot tell you

- Whether the data is accurate, current or worth its price.
- Whether the seller honours what it sells. A valid handshake is a payer's opening move answered
  correctly; it is not the trade.
- Whether a seller outside the roster is bad. The roster is the top 1,000 by score, and the
  publisher's own payment address is graded A while sitting outside it. Absence is not a verdict.
- Anything about safety. The publisher declines to make a safety claim, and this reference does not
  invent one.

## Attribution

Data: x402-list.com (CC BY 4.0). Its service data is copied daily and reformatted; the grades and
ranks are computed by Blockchain IQ, not by x402-list.com.

## The last honest test

Pay the cheapest resource the seller offers and read what comes back. That is the only check that
answers the question a grade cannot: whether the thing you bought is the thing you were sold.
