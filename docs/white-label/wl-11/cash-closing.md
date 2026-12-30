# Counting physical cash

Open Cash book for the business day. No shift is required. Enter the opening float, record additions and withdrawals with reasons, then count the drawer. The server recalculates the expected amount and rejects stale totals and revisions.

| Tested component | MMK counted |
|---|---:|
| Opening | 100,000 |
| Net counter cash received | 250,000 |
| Other collected cash, additions and withdrawals | 0 |
| Cash expenses | −30,000 |
| Cash refunds | −20,000 |
| Digital transfer of 150,000 | 0 |
| Uncollected COD of 80,000 | 0 |
| **Expected closing cash** | **300,000** |

Difference equals counted minus expected. Counting 300,000 gave zero. A reasoned recount of 299,000 gave −1,000. Each close stores immutable figures, time, actor and notes. Closing does not freeze trading. Later corrections or late collections require a new close revision to reflect the updated figures.
