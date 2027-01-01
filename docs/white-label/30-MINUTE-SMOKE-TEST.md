# First 30 minutes on a prepared test site

Use the test links and separate fictional buyer, operator, owner and cashier profiles from [UAT setup](FINAL-UAT-CHECKLIST.md). Never send real money. Record references in [the register](wl-14/uat.csv).

| Minutes | Action | Check |
|---|---|---|
| 0–4 | Open the marketplace, switch language and open an individual ad and a giveaway. | Both retain their own contact flows. Return to Shop. |
| 4–9 | Find Golden Rose and Nova Tech. Save a shop, pick one in-stock item from each and note prices. | Two sellers and independent groups. Change a quantity and verify the sum. |
| 9–14 | Choose pickup at one store, delivery at the other and separate payment options. Review and submit once. | Two order references with distinct fees and recipients. Reload history without resubmitting. |
| 14–19 | Open the owner inbox. Compare the buyer's amount, upload a fictional transfer receipt as buyer and review it as that store. | Only that store can access it. Verify the other order remains independent. |
| 19–24 | Complete pickup. Sign into POS as cashier, sell one tracked item and find the receipt. | Stock decreases once and cost and staff settings remain private. |
| 24–28 | Open the owner's daily report. Compare receipts and collected money, then try the same report as cashier. | Results reconcile and cashier access is restricted. |
| 28–30 | Record order references, defects and screenshots, then log out. | Back navigation cannot reveal private records in a new session. |

Stop immediately for another shop's data, wrong payment recipient, duplicate order, unexplained stock or cash difference. Preserve the affected references and follow [rollback](DEPLOYMENT-ROLLBACK.md).
