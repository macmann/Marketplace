# Operator guide

1. Sign in as a platform administrator. Choose Applications, find the eligible shop and use Manage. Confirm the store, app name and language. Open step 3, Branding.
2. Drop a PNG, JPEG or WebP on **Master logo**, browse, use a phone camera or select saved project artwork. Use store logo is available when the published design includes one. Keep the original file. Studio also retains new originals privately.
3. Choose Fit for wordmarks or Fill for intentional clipping. Drag with a pointer or touch, or use the keyboard and position controls. Adjust zoom, centre, rotate in quarter turns and increase safe padding until the important content is inside the masks. Reset crop returns to centred fit with 6% padding. Check transparent edges against light and dark surfaces. A solid crop background is baked into the image. Launcher and splash background is a separate native setting.
4. Choose a suggested colour if appropriate. It changes the primary and picks white or black for the secondary. Review those colours in Design. Suggestions do nothing until selected. A white mark may need a solid contrasting background. Choose a square symbol for a wordmark that is illegible at tab size.
5. Press **Generate branding**. Until then the placement gallery shows the prior draft. Wait for Saved before closing. Save draft reopens the editor. Undo and redo apply to draft changes. Generating never publishes. Leaving an unfinished crop through the step controls prompts for confirmation.
6. In Destinations, use Replace beside Launcher icon or Splash screen to upload independent square artwork. Each replacement uses a centred default fit. Website, header and tab support the same override. Inherit regenerates that placement from the master. Check each label after replacing or removing a master.
7. Expand Branding history & comparison, pick a revision, inspect Earlier → Draft, then Restore as draft and confirm. Review other fields too. Recovery restores a design snapshot, retains the bound app name and leaves publication, package, signing and version allocation under current controls.
8. Review the phone in both languages and sizes. On Review, compare published and draft assets. For compatible changes use Publish configuration. Refresh the website or fetch the next supported configuration. For a launcher, splash or native background change, leave the draft saved or choose the outputs and **Publish & build** together. There is no separate partial-release queue. A successful build still needs installation for the launcher to change.
9. Check Build centre for queue progress and Releases for authorized downloads. Settings dates the configuration snapshot. Verification needed means an operator must check the worker, HTTPS exchange and a canary build. A configured provider alone says nothing about reachability. A temporary signing key cannot guarantee an in-place upgrade.

## Sales demonstration

Choose Quick Demo, enter a shop name, start the demo and select a category. Fashion, Electronics, Beauty and Groceries suggest Boutique, Catalog, Luxe and Market. Add artwork, generate and choose Preview demo. Inspect full-screen presentation before creating a read-only link. Revoke the link when finished. Starting merchant onboarding creates an assisted record and does not approve a store. Demos expire after 14 days and shared links after 24 hours.

## Recovery

- Re-export a malformed, animated, oversized or invisible file as a static RGB/RGBA image. A filename change does not convert an image. Centre a completely off-frame crop before trying again.
- A low-resolution upload cannot recover missing detail. Use a larger source. Restore Fit if a tall or wide image clips.
- For a stale revision reload and compare history. For a usage limit review retention and abandoned inputs. Avoid deleting referenced images.
- For a failed build keep the build ID, inspect the worker and confirm the approved commit and certificate. Never replace a key to get past a mismatch. A previous installed app may require a different signing lineage.
